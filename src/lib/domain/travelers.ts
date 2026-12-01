import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { domainAuditEvents } from "@/db/schema/audit";
import { travelerDocuments, travelerGroups, travelers, visaChecklistItems } from "@/db/schema/travelers";
import { tripWorkflow } from "@/db/schema/trip-workflow";
import { hasStaffPermission } from "@/lib/auth/policy";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { DomainCommandError } from "./errors";
import { nextTravelerGroupState } from "./traveler-policy";
import type { CommandContext } from "./types";

type GroupCommand =
    | { command: "activate"; expectedVersion: number }
    | { command: "complete" | "archive" | "restore"; expectedVersion: number; reason: string }
    | { command: "assign_agent"; expectedVersion: number; agentId: string | null; reason: string };

export async function editTravelerGroup(id: string, expectedVersion: number, values: Partial<Pick<typeof travelerGroups.$inferInsert, "name" | "customerEmail" | "emergencyContact">>) {
    const [updated] = await db.update(travelerGroups).set({ ...values, version: sql`${travelerGroups.version} + 1`, updatedAt: new Date() }).where(and(eq(travelerGroups.id, id), eq(travelerGroups.version, expectedVersion))).returning();
    if (!updated) { const [exists] = await db.select({ id: travelerGroups.id }).from(travelerGroups).where(eq(travelerGroups.id, id)).limit(1); if (!exists) throw new DomainCommandError("Traveler group not found", "NOT_FOUND", 404); throw new DomainCommandError("This group changed. Reload and try again.", "STALE_VERSION", 409); }
    return updated;
}

export async function executeTravelerGroupCommand(id: string, input: GroupCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        let targetAgent: typeof agents.$inferSelect | null = null;
        if (input.command === "assign_agent" && input.agentId) {
            [targetAgent] = await tx.select().from(agents).where(eq(agents.id, input.agentId)).for("update");
            if (!targetAgent || targetAgent.status !== "active") throw new DomainCommandError("Assigned agent must be active.", "BUSINESS_RULE_VIOLATION", 422);
            const allowed = hasStaffPermission({ authConfigured: true, identity: { role: "agent", permissions: targetAgent.permissions } }, PERMISSIONS.customersWrite);
            if (!allowed) throw new DomainCommandError("Assigned agent lacks customer write permission.", "BUSINESS_RULE_VIOLATION", 422);
        }
        const [current] = await tx.select().from(travelerGroups).where(eq(travelerGroups.id, id)).for("update");
        if (!current) throw new DomainCommandError("Traveler group not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion) throw new DomainCommandError("This group changed. Reload and try again.", "STALE_VERSION", 409);
        let nextStatus = current.status; let assignedAgentId = current.assignedAgentId;
        if (input.command === "assign_agent") assignedAgentId = input.agentId;
        else {
            const next = nextTravelerGroupState(current.status, input.command);
            if (!next) throw new DomainCommandError(`Cannot ${input.command} a ${current.status} traveler group.`, "CONFLICT", 409);
            nextStatus = next;
            if (input.command === "archive") {
                const memberRows = await tx.select({ id: travelers.id }).from(travelers).where(eq(travelers.groupId, id)).for("update");
                const memberIds = memberRows.map((row) => row.id);
                const outstandingDocs = memberIds.length ? await tx.select({ id: travelerDocuments.id }).from(travelerDocuments).where(and(inArray(travelerDocuments.travelerId, memberIds), inArray(travelerDocuments.status, ["requested", "uploaded", "under_review", "rejected"]))).limit(1) : [];
                const activeTrip = current.leadId ? await tx.select({ leadId: tripWorkflow.leadId }).from(tripWorkflow).where(and(eq(tripWorkflow.leadId, current.leadId), inArray(tripWorkflow.stage, ["proposed", "accepted", "booked"]))).limit(1) : [];
                const blockers = [...(outstandingDocs.length ? ["outstanding documents"] : []), ...(activeTrip.length ? ["active trip workflow"] : [])];
                if (blockers.length) throw new DomainCommandError(`Resolve ${blockers.join(" and ")} before archiving.`, "BUSINESS_RULE_VIOLATION", 422);
            }
        }
        const [updated] = await tx.update(travelerGroups).set({ status: nextStatus, assignedAgentId, version: sql`${travelerGroups.version} + 1`, updatedAt: new Date() }).where(and(eq(travelerGroups.id, id), eq(travelerGroups.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This group changed. Reload and try again.", "STALE_VERSION", 409);
        await tx.insert(domainAuditEvents).values({ entityType: "traveler_group", entityId: id, command: input.command, previousState: { status: current.status, assignedAgentId: current.assignedAgentId, version: current.version }, newState: { status: updated.status, assignedAgentId: updated.assignedAgentId, version: updated.version }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason: "reason" in input ? input.reason : null, correlationId: context.correlationId });
        return updated;
    });
}

export async function editTraveler(groupId: string, travelerId: string, expectedVersion: number, values: Partial<Omit<typeof travelers.$inferInsert, "id" | "groupId" | "version" | "createdAt" | "updatedAt">>) {
    const [updated] = await db.update(travelers).set({ ...values, version: sql`${travelers.version} + 1`, updatedAt: new Date() }).where(and(eq(travelers.id, travelerId), eq(travelers.groupId, groupId), eq(travelers.version, expectedVersion))).returning();
    if (!updated) { const [exists] = await db.select({ id: travelers.id }).from(travelers).where(and(eq(travelers.id, travelerId), eq(travelers.groupId, groupId))).limit(1); if (!exists) throw new DomainCommandError("Traveler not found in this group", "NOT_FOUND", 404); throw new DomainCommandError("This traveler changed. Reload and try again.", "STALE_VERSION", 409); }
    return updated;
}

export async function removeTraveler(groupId: string, travelerId: string) {
    return db.transaction(async (tx) => {
        const [group] = await tx.select().from(travelerGroups).where(eq(travelerGroups.id, groupId)).for("update"); if (!group) throw new DomainCommandError("Traveler group not found", "NOT_FOUND", 404);
        const [traveler] = await tx.select().from(travelers).where(and(eq(travelers.id, travelerId), eq(travelers.groupId, groupId))).for("update"); if (!traveler) throw new DomainCommandError("Traveler not found in this group", "NOT_FOUND", 404);
        const [document] = await tx.select({ id: travelerDocuments.id }).from(travelerDocuments).where(eq(travelerDocuments.travelerId, travelerId)).limit(1);
        const [checklist] = await tx.select({ id: visaChecklistItems.id }).from(visaChecklistItems).where(eq(visaChecklistItems.travelerId, travelerId)).limit(1);
        if (traveler.isPrimary || document || checklist) throw new DomainCommandError("Traveler history must be retained because this traveler is primary or has document/visa records.", "BUSINESS_RULE_VIOLATION", 422);
        await tx.delete(travelers).where(eq(travelers.id, travelerId)); return { id: travelerId };
    });
}
