import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import { tripWorkflow } from "@/db/schema/trip-workflow";
import { DomainCommandError } from "./errors";
import { canTransitionFollowUp, type FollowUpCommandName } from "./follow-up-policy";
import type { CommandContext } from "./types";

type FollowUpCommand =
    | { command: "complete"; expectedVersion: number; outcome: string }
    | { command: "cancel"; expectedVersion: number; reason: string }
    | { command: "reopen"; expectedVersion: number; reason: string }
    | { command: "reschedule"; expectedVersion: number; scheduledAt: string; reason: string };

export async function scheduleFollowUp(
    input: Omit<typeof followUps.$inferInsert, "id" | "createdAt" | "updatedAt" | "version" | "completedAt" | "generationKey">,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        if (input.leadId) {
            const [lead] = await tx.select({ id: leads.id, status: leads.status }).from(leads).where(eq(leads.id, input.leadId)).for("update");
            if (!lead) throw new DomainCommandError("Lead not found", "NOT_FOUND", 404);
            const category = input.category ?? "sales";
            if (category === "sales" && ["lost", "won"].includes(lead.status))
                throw new DomainCommandError("Sales follow-ups cannot be scheduled for a closed lead.", "BUSINESS_RULE_VIOLATION", 422);
            if (category === "operations") {
                const [trip] = await tx.select({ stage: tripWorkflow.stage }).from(tripWorkflow).where(eq(tripWorkflow.leadId, lead.id));
                if (lead.status !== "won" || trip?.stage !== "booked")
                    throw new DomainCommandError("Operational tasks require a confirmed booking.", "BUSINESS_RULE_VIOLATION", 422);
            }
        }
        if (input.category === "operations" && !input.leadId)
            throw new DomainCommandError("Operational tasks require a booking relationship.", "BUSINESS_RULE_VIOLATION", 422);
        const [created] = await tx.insert(followUps).values({ ...input, category: input.category ?? "sales", status: "scheduled", completedAt: null }).returning();
        if (created.category === "sales") await syncLeadNextFollowUp(tx, created.leadId);
        await tx.insert(domainAuditEvents).values({
            entityType: "follow_up", entityId: created.id, command: "schedule",
            previousState: {}, newState: { status: created.status, scheduledAt: created.scheduledAt.toISOString(), version: created.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role,
            correlationId: context.correlationId,
        });
        return created;
    });
}

export async function syncLeadNextFollowUp(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], leadId: string | null) {
    if (!leadId) return;
    const [next] = await tx
        .select({ scheduledAt: followUps.scheduledAt })
        .from(followUps)
        .where(and(eq(followUps.leadId, leadId), eq(followUps.status, "scheduled"), eq(followUps.category, "sales")))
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
        const [preview] = await tx.select({ leadId: followUps.leadId, category: followUps.category }).from(followUps).where(eq(followUps.id, id)).limit(1);
        if (!preview) throw new DomainCommandError("Follow-up not found", "NOT_FOUND", 404);
        const leadIds = [...new Set([preview.leadId, values.leadId].filter((value): value is string => Boolean(value)))].sort();
        if (leadIds.length) {
            const linkedLeads = await tx.select({ id: leads.id, status: leads.status }).from(leads).where(inArray(leads.id, leadIds)).orderBy(asc(leads.id)).for("update");
            if (linkedLeads.length !== leadIds.length) throw new DomainCommandError("Lead not found", "NOT_FOUND", 404);
            const target = values.leadId ? linkedLeads.find((lead) => lead.id === values.leadId) : null;
            if (target && preview.category === "sales" && ["lost", "won"].includes(target.status))
                throw new DomainCommandError("Sales follow-ups cannot be assigned to a closed lead.", "BUSINESS_RULE_VIOLATION", 422);
            if (target && preview.category === "operations") {
                const [trip] = await tx.select({ stage: tripWorkflow.stage }).from(tripWorkflow).where(eq(tripWorkflow.leadId, target.id));
                if (target.status !== "won" || trip?.stage !== "booked")
                    throw new DomainCommandError("Operational tasks require a confirmed booking.", "BUSINESS_RULE_VIOLATION", 422);
            }
        }
        const [current] = await tx.select().from(followUps).where(eq(followUps.id, id)).for("update");
        if (!current) throw new DomainCommandError("Follow-up not found", "NOT_FOUND", 404);
        if (current.version !== expectedVersion)
            throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        const [updated] = await tx.update(followUps).set({ ...values, version: sql`${followUps.version} + 1`, updatedAt: new Date() })
            .where(and(eq(followUps.id, id), eq(followUps.version, expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This follow-up changed. Reload and try again.", "STALE_VERSION", 409);
        if (current.category === "sales") {
            await syncLeadNextFollowUp(tx, current.leadId);
            if (values.leadId !== undefined && values.leadId !== current.leadId) await syncLeadNextFollowUp(tx, values.leadId);
        }
        return updated;
    });
}

export async function executeFollowUpCommand(id: string, input: FollowUpCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [preview] = await tx.select({ leadId: followUps.leadId }).from(followUps).where(eq(followUps.id, id)).limit(1);
        if (!preview) throw new DomainCommandError("Follow-up not found", "NOT_FOUND", 404);
        if (preview.leadId) await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, preview.leadId)).for("update");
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
        if (current.category === "sales") await syncLeadNextFollowUp(tx, current.leadId);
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
