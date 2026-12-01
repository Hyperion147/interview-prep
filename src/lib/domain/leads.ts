import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import { leadActivities } from "@/db/schema/whatsapp";
import { DomainCommandError } from "./errors";
import { nextLeadState, type LeadCommandName } from "./lead-policy";
import type { CommandContext } from "./types";

type LeadCommand =
    | { command: "mark_contacted"; expectedVersion: number }
    | { command: "qualify"; expectedVersion: number }
    | { command: "close_lost"; expectedVersion: number; reason: string }
    | { command: "reopen"; expectedVersion: number; reason: string };

export async function editLead(
    id: string,
    expectedVersion: number,
    values: Partial<Omit<typeof leads.$inferInsert, "id" | "status" | "version" | "createdAt" | "updatedAt">>,
) {
    const [updated] = await db.update(leads).set({ ...values, version: sql`${leads.version} + 1`, updatedAt: new Date() })
        .where(and(eq(leads.id, id), eq(leads.version, expectedVersion))).returning();
    if (!updated) {
        const [exists] = await db.select({ id: leads.id }).from(leads).where(eq(leads.id, id)).limit(1);
        if (!exists) throw new DomainCommandError("Lead not found", "NOT_FOUND", 404);
        throw new DomainCommandError("This lead changed. Reload and try again.", "STALE_VERSION", 409);
    }
    return updated;
}

export async function executeLeadCommand(id: string, input: LeadCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [current] = await tx.select().from(leads).where(eq(leads.id, id)).for("update");
        if (!current) throw new DomainCommandError("Lead not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError("This lead changed. Reload and try again.", "STALE_VERSION", 409);
        const nextStatus = nextLeadState(current.status, input.command as LeadCommandName);
        if (!nextStatus)
            throw new DomainCommandError(`Cannot ${input.command.replaceAll("_", " ")} a ${current.status} lead.`, "CONFLICT", 409);
        const now = new Date();
        const reason = "reason" in input ? input.reason : null;
        const [updated] = await tx.update(leads).set({
            status: nextStatus,
            ...(nextStatus === "lost" ? { nextFollowUpAt: null } : {}),
            version: sql`${leads.version} + 1`, updatedAt: now,
        }).where(and(eq(leads.id, id), eq(leads.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This lead changed. Reload and try again.", "STALE_VERSION", 409);

        if (nextStatus === "lost") {
            const pending = await tx.select().from(followUps).where(and(eq(followUps.leadId, id), eq(followUps.category, "sales"), inArray(followUps.status, ["scheduled", "missed"]))).for("update");
            for (const task of pending) {
                const [cancelled] = await tx.update(followUps).set({ status: "cancelled", outcome: `Lead lost: ${reason}`, completedAt: null, version: sql`${followUps.version} + 1`, updatedAt: now })
                    .where(and(eq(followUps.id, task.id), eq(followUps.version, task.version))).returning();
                if (cancelled) await tx.insert(domainAuditEvents).values({
                    entityType: "follow_up", entityId: task.id, command: "cancel_due_to_lead_loss",
                    previousState: { status: task.status, version: task.version }, newState: { status: cancelled.status, version: cancelled.version },
                    actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason,
                    correlationId: context.correlationId,
                });
            }
        }

        await tx.insert(leadActivities).values({
            leadId: id, kind: "stage_change", body: `Stage changed from ${current.status} to ${nextStatus}`,
            metadata: { command: input.command, from: current.status, to: nextStatus, reason, actorAuthUserId: context.actor.authUserId },
        });
        await tx.insert(domainAuditEvents).values({
            entityType: "lead", entityId: id, command: input.command,
            previousState: { status: current.status, version: current.version }, newState: { status: updated.status, version: updated.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason,
            correlationId: context.correlationId,
        });
        return updated;
    });
}
