import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import { DomainCommandError } from "./errors";
import { canTransitionFollowUp, type FollowUpCommandName } from "./follow-up-policy";
import type { CommandContext } from "./types";

type FollowUpCommand =
    | { command: "complete"; expectedVersion: number; outcome: string }
    | { command: "cancel"; expectedVersion: number; reason: string }
    | { command: "reopen"; expectedVersion: number; reason: string }
    | { command: "reschedule"; expectedVersion: number; scheduledAt: string; reason: string };

export async function scheduleFollowUp(
    input: Omit<typeof followUps.$inferInsert, "id" | "createdAt" | "updatedAt" | "version" | "completedAt">,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        const [created] = await tx.insert(followUps).values({ ...input, status: "scheduled", completedAt: null }).returning();
        await syncLeadNextFollowUp(tx, created.leadId);
        await tx.insert(domainAuditEvents).values({
            entityType: "follow_up", entityId: created.id, command: "schedule",
            previousState: {}, newState: { status: created.status, scheduledAt: created.scheduledAt.toISOString(), version: created.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role,
            correlationId: context.correlationId,
        });
        return created;
    });
}

async function syncLeadNextFollowUp(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], leadId: string | null) {
    if (!leadId) return;
    const [next] = await tx
        .select({ scheduledAt: followUps.scheduledAt })
        .from(followUps)
        .where(and(eq(followUps.leadId, leadId), eq(followUps.status, "scheduled")))
        .orderBy(asc(followUps.scheduledAt))
        .limit(1);
    await tx.update(leads).set({
        nextFollowUpAt: next?.scheduledAt ?? null,
        version: sql`${leads.version} + 1`,
        updatedAt: new Date(),
    }).where(eq(leads.id, leadId));
}

export async function editFollowUp(
    id: string,
    expectedVersion: number,
    values: Partial<Pick<typeof followUps.$inferInsert, "leadId" | "title" | "channel" | "priority" | "notes">>,
) {
    return db.transaction(async (tx) => {
        const [current] = await tx.select().from(followUps).where(eq(followUps.id, id)).for("update");
        if (!current) throw new DomainCommandError("Follow-up not found", "NOT_FOUND", 404);
        if (current.version !== expectedVersion)
            throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        const [updated] = await tx.update(followUps).set({ ...values, version: sql`${followUps.version} + 1`, updatedAt: new Date() })
            .where(and(eq(followUps.id, id), eq(followUps.version, expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        await syncLeadNextFollowUp(tx, current.leadId);
        if (values.leadId !== undefined && values.leadId !== current.leadId) await syncLeadNextFollowUp(tx, values.leadId);
        return updated;
    });
}

export async function executeFollowUpCommand(id: string, input: FollowUpCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [current] = await tx.select().from(followUps).where(eq(followUps.id, id)).for("update");
        if (!current) throw new DomainCommandError("Follow-up not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        if (!canTransitionFollowUp(current.status, input.command as FollowUpCommandName))
            throw new DomainCommandError(`Cannot ${input.command.replaceAll("_", " ")} a ${current.status} follow-up.`, "CONFLICT", 409);

        const now = new Date();
        const nextStatus = input.command === "complete" ? "completed" : input.command === "cancel" ? "cancelled" : "scheduled";
        const reason = "reason" in input ? input.reason : input.outcome;
        const [updated] = await tx.update(followUps).set({
            status: nextStatus,
            ...(input.command === "complete" ? { outcome: input.outcome, completedAt: now } : {}),
            ...(input.command === "cancel" ? { outcome: input.reason, completedAt: null } : {}),
            ...(input.command === "reopen" ? { outcome: null, completedAt: null } : {}),
            ...(input.command === "reschedule" ? { scheduledAt: new Date(input.scheduledAt), completedAt: null } : {}),
            version: sql`${followUps.version} + 1`,
            updatedAt: now,
        }).where(and(eq(followUps.id, id), eq(followUps.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        await syncLeadNextFollowUp(tx, current.leadId);
        await tx.insert(domainAuditEvents).values({
            entityType: "follow_up", entityId: id, command: input.command,
            previousState: { status: current.status, scheduledAt: current.scheduledAt.toISOString(), version: current.version },
            newState: { status: updated.status, scheduledAt: updated.scheduledAt.toISOString(), version: updated.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role,
            reason, correlationId: context.correlationId,
        });
        return updated;
    });
}
