import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { domainAuditEvents } from "@/db/schema/audit";
import { leads } from "@/db/schema/leads";
import { leadActivities, leadAutomation, whatsappMessages } from "@/db/schema/whatsapp";
import { hasStaffPermission } from "@/lib/auth/policy";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { DomainCommandError } from "./errors";
import type { CommandContext } from "./types";

export type ConversationCommand =
    | { command: "assign"; expectedVersion: number; agentId: string; reason: string }
    | { command: "unassign"; expectedVersion: number; reason: string }
    | { command: "mark_read" | "mark_unread" | "accept_handoff"; expectedVersion: number }
    | { command: "request_handoff" | "resolve" | "reopen"; expectedVersion: number; reason: string }
    | { command: "set_important"; expectedVersion: number; important: boolean };

export async function createConversationNote(
    leadId: string,
    note: string,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        const [lead] = await tx
            .select({ id: leads.id })
            .from(leads)
            .where(eq(leads.id, leadId));
        if (!lead)
            throw new DomainCommandError(
                "Conversation lead not found",
                "NOT_FOUND",
                404,
            );
        const [created] = await tx
            .insert(leadActivities)
            .values({
                leadId,
                kind: "note",
                body: note,
                createdByAuthUserId: context.actor.authUserId,
            })
            .returning();
        await tx.insert(domainAuditEvents).values({
            entityType: "conversation_note",
            entityId: created.id,
            command: "create",
            previousState: {},
            newState: { leadId, createdAt: created.createdAt.toISOString() },
            actorAuthUserId: context.actor.authUserId,
            actorRole: context.actor.role,
            correlationId: context.correlationId,
        });
        return created;
    });
}

export async function executeConversationCommand(leadId: string, input: ConversationCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        let targetAgent: typeof agents.$inferSelect | null = null;
        if (input.command === "assign") {
            [targetAgent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
            if (!targetAgent || targetAgent.status !== "active") throw new DomainCommandError("Conversation assignee must be active.", "BUSINESS_RULE_VIOLATION", 422);
            const allowed = hasStaffPermission({ authConfigured: true, identity: { role: "agent", permissions: targetAgent.permissions } }, PERMISSIONS.conversationsWrite);
            if (!allowed) throw new DomainCommandError("Assignee lacks conversation write permission.", "BUSINESS_RULE_VIOLATION", 422);
        }
        const [lead] = await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, leadId)).for("update");
        if (!lead) throw new DomainCommandError("Conversation lead not found", "NOT_FOUND", 404);
        const [current] = await tx.select().from(leadAutomation).where(eq(leadAutomation.leadId, leadId)).for("update");
        if (!current) throw new DomainCommandError("Conversation not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion) throw new DomainCommandError("This conversation changed. Reload and try again.", "STALE_VERSION", 409);
        if (input.command === "resolve" && current.inboxStatus === "done") throw new DomainCommandError("Conversation is already resolved.", "CONFLICT", 409);
        if (input.command === "reopen" && current.inboxStatus === "open") throw new DomainCommandError("Conversation is already open.", "CONFLICT", 409);
        if (input.command === "accept_handoff" && !current.handoffRequired) throw new DomainCommandError("No human handoff is pending.", "CONFLICT", 409);
        const now = new Date();
        const values: Partial<typeof leadAutomation.$inferInsert> = { version: sql`${leadAutomation.version} + 1` as unknown as number, updatedAt: now };
        if (input.command === "assign") values.assignedAgentId = input.agentId;
        if (input.command === "unassign") values.assignedAgentId = null;
        if (input.command === "mark_read") values.lastViewedAt = now;
        if (input.command === "mark_unread") values.lastViewedAt = null;
        if (input.command === "request_handoff") { values.handoffRequired = true; values.handoffReason = input.reason; values.autoReplyEnabled = false; }
        if (input.command === "accept_handoff") { values.handoffRequired = false; values.autoReplyEnabled = false; }
        if (input.command === "resolve") { values.inboxStatus = "done"; values.handoffRequired = false; }
        if (input.command === "reopen") values.inboxStatus = "open";
        if (input.command === "set_important") values.important = input.important;
        const [updated] = await tx.update(leadAutomation).set(values).where(and(eq(leadAutomation.leadId, leadId), eq(leadAutomation.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This conversation changed. Reload and try again.", "STALE_VERSION", 409);
        await tx.insert(domainAuditEvents).values({ entityType: "conversation", entityId: leadId, command: input.command, previousState: { inboxStatus: current.inboxStatus, assignedAgentId: current.assignedAgentId, handoffRequired: current.handoffRequired, version: current.version }, newState: { inboxStatus: updated.inboxStatus, assignedAgentId: updated.assignedAgentId, handoffRequired: updated.handoffRequired, version: updated.version }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason: "reason" in input ? input.reason : null, correlationId: context.correlationId });
        return updated;
    });
}

export async function recordInboundConversation(input: { id: string; leadId: string; body: string; receivedAt: Date; handoff: boolean; handoffReason?: string }) {
    return db.transaction(async (tx) => {
        const [lead] = await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, input.leadId)).for("update");
        if (!lead) throw new DomainCommandError("Lead not found", "NOT_FOUND", 404);
        const inserted = await tx.insert(whatsappMessages).values({ id: input.id, leadId: input.leadId, direction: "inbound", status: "received", body: input.body, providerTimestamp: input.receivedAt }).onConflictDoNothing().returning({ id: whatsappMessages.id });
        if (!inserted.length) return { duplicate: true };
        const [before] = await tx.select().from(leadAutomation).where(eq(leadAutomation.leadId, input.leadId)).for("update");
        const reopened = before?.inboxStatus === "done";
        const update = { lastInboundAt: input.receivedAt, inboxStatus: "open" as const, ...(input.handoff ? { handoffRequired: true, handoffReason: input.handoffReason ?? "Inbound message requires human review", autoReplyEnabled: false } : {}), version: (before?.version ?? 0) + 1, updatedAt: new Date() };
        await tx.insert(leadAutomation).values({ leadId: input.leadId, ...update }).onConflictDoUpdate({ target: leadAutomation.leadId, set: update });
        if (reopened || input.handoff) await tx.insert(domainAuditEvents).values({ entityType: "conversation", entityId: input.leadId, command: input.handoff ? "request_handoff" : "reopen_on_inbound", previousState: { inboxStatus: before?.inboxStatus ?? "open", handoffRequired: before?.handoffRequired ?? false, version: before?.version ?? 0 }, newState: { inboxStatus: "open", handoffRequired: input.handoff || before?.handoffRequired || false, version: update.version }, actorRole: "system", reason: input.handoffReason });
        return { duplicate: false };
    });
}
