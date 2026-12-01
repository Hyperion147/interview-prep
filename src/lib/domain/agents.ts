import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { domainAuditEvents } from "@/db/schema/audit";
import { travelerGroups } from "@/db/schema/travelers";
import { leadAutomation } from "@/db/schema/whatsapp";
import { hasStaffPermission } from "@/lib/auth/policy";
import { PERMISSIONS, sanitizeAgentPermissions } from "@/lib/auth/permissions";
import { DomainCommandError } from "./errors";
import { nextAgentState } from "./agent-policy";
import type { CommandContext } from "./types";

type AgentCommand =
    | { command: "activate"; expectedVersion: number }
    | { command: "suspend"; expectedVersion: number; reason: string; replacementAgentId?: string | null }
    | { command: "reactivate"; expectedVersion: number; reason: string }
    | { command: "update_permissions"; expectedVersion: number; permissions: string[]; reason: string };

function targetCan(agent: typeof agents.$inferSelect, permission: typeof PERMISSIONS.customersWrite | typeof PERMISSIONS.conversationsWrite) {
    return hasStaffPermission({ authConfigured: true, identity: { role: "agent", permissions: agent.permissions } }, permission);
}

export async function editAgentProfile(id: string, expectedVersion: number, values: { fullName?: string; phone?: string | null }) {
    const [updated] = await db.update(agents).set({ ...values, version: sql`${agents.version} + 1`, updatedAt: new Date() })
        .where(and(eq(agents.id, id), eq(agents.version, expectedVersion))).returning();
    if (!updated) {
        const [exists] = await db.select({ id: agents.id }).from(agents).where(eq(agents.id, id)).limit(1);
        if (!exists) throw new DomainCommandError("Agent not found", "NOT_FOUND", 404);
        throw new DomainCommandError("This agent changed. Reload and try again.", "STALE_VERSION", 409);
    }
    return updated;
}

export async function getAgentWorkload(id: string) {
    const [[agent], groups, conversations] = await Promise.all([
        db.select().from(agents).where(eq(agents.id, id)).limit(1),
        db.select({ id: travelerGroups.id, name: travelerGroups.name, status: travelerGroups.status }).from(travelerGroups).where(eq(travelerGroups.assignedAgentId, id)),
        db.select({ leadId: leadAutomation.leadId, inboxStatus: leadAutomation.inboxStatus, handoffRequired: leadAutomation.handoffRequired }).from(leadAutomation).where(eq(leadAutomation.assignedAgentId, id)),
    ]);
    if (!agent) throw new DomainCommandError("Agent not found", "NOT_FOUND", 404);
    return { agent, groups, conversations, activeGroups: groups.filter((group) => !["completed", "cancelled"].includes(group.status)).length, openConversations: conversations.filter((conversation) => conversation.inboxStatus === "open").length, handoffs: conversations.filter((conversation) => conversation.handoffRequired).length };
}

export async function executeAgentCommand(id: string, input: AgentCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const lockIds = [...new Set([id, input.command === "suspend" ? input.replacementAgentId : null].filter((value): value is string => Boolean(value)))].sort();
        const lockedAgents = await tx.select().from(agents).where(inArray(agents.id, lockIds)).orderBy(asc(agents.id)).for("update");
        const current = lockedAgents.find((agent) => agent.id === id);
        if (!current) throw new DomainCommandError("Agent not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion) throw new DomainCommandError("This agent changed. Reload and try again.", "STALE_VERSION", 409);
        if (input.command === "update_permissions" && current.authUserId === context.actor.authUserId)
            throw new DomainCommandError("Staff cannot change their own privileges.", "BUSINESS_RULE_VIOLATION", 422);
        let replacement: typeof current | null = null;
        if (input.command === "suspend" && input.replacementAgentId) {
            if (input.replacementAgentId === id) throw new DomainCommandError("Replacement agent must be different.", "BUSINESS_RULE_VIOLATION", 422);
            replacement = lockedAgents.find((agent) => agent.id === input.replacementAgentId) ?? null;
            if (!replacement || replacement.status !== "active") throw new DomainCommandError("Replacement agent must be active.", "BUSINESS_RULE_VIOLATION", 422);
        }
        const now = new Date();
        let nextStatus = current.status;
        let permissions = current.permissions;
        if (input.command === "update_permissions") permissions = sanitizeAgentPermissions(input.permissions);
        else {
            const next = nextAgentState(current.status, input.command);
            if (!next) throw new DomainCommandError(`Cannot ${input.command} an ${current.status} agent.`, "CONFLICT", 409);
            nextStatus = next;
        }
        const [updated] = await tx.update(agents).set({ status: nextStatus, permissions, version: sql`${agents.version} + 1`, updatedAt: now })
            .where(and(eq(agents.id, id), eq(agents.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This agent changed. Reload and try again.", "STALE_VERSION", 409);
        const effects = { travelerGroups: 0, conversations: 0 };
        if (input.command === "suspend") {
            const groupTarget = replacement && targetCan(replacement, PERMISSIONS.customersWrite) ? replacement.id : null;
            const conversationTarget = replacement && targetCan(replacement, PERMISSIONS.conversationsWrite) ? replacement.id : null;
            const groupRows = await tx.update(travelerGroups).set({ assignedAgentId: groupTarget, version: sql`${travelerGroups.version} + 1`, updatedAt: now }).where(eq(travelerGroups.assignedAgentId, id)).returning({ id: travelerGroups.id });
            const conversationRows = await tx.update(leadAutomation).set({ assignedAgentId: conversationTarget, version: sql`${leadAutomation.version} + 1`, updatedAt: now }).where(eq(leadAutomation.assignedAgentId, id)).returning({ id: leadAutomation.leadId });
            effects.travelerGroups = groupRows.length; effects.conversations = conversationRows.length;
        }
        const reason = "reason" in input ? input.reason : null;
        await tx.insert(domainAuditEvents).values({ entityType: "agent", entityId: id, command: input.command, previousState: { status: current.status, permissions: current.permissions, version: current.version }, newState: { status: updated.status, permissions: updated.permissions, version: updated.version, effects }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason, correlationId: context.correlationId });
        return { agent: updated, effects };
    });
}
