import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { travelerDocuments, visaChecklistItems } from "@/db/schema/travelers";
import { visaApplications } from "@/db/schema/visas";
import { DomainCommandError } from "./errors";
import { nextReviewState, nextTravelerDocumentState, type ReviewCommand, type TravelerDocumentCommand } from "./visa-policy";
import { calculateVisaReadiness } from "./visa-readiness";
import type { CommandContext } from "./types";

type ChecklistCommand = { itemId: string; command: ReviewCommand; expectedVersion: number; reason?: string };
type DocumentCommand = { command: TravelerDocumentCommand; expectedVersion: number; reason?: string };

async function readinessFor(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], applicationId: string) {
    const rows = await tx.select({ required: visaChecklistItems.required, status: visaChecklistItems.status })
        .from(visaChecklistItems).where(eq(visaChecklistItems.visaApplicationId, applicationId));
    return calculateVisaReadiness(rows);
}

async function cacheReadiness(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], applicationId: string) {
    const readiness = await readinessFor(tx, applicationId);
    const [application] = await tx.update(visaApplications).set({
        progress: readiness.progress,
        documentStatus: readiness.documentStatus,
        version: sql`${visaApplications.version} + 1`,
        updatedAt: new Date(),
    }).where(eq(visaApplications.id, applicationId)).returning();
    return { readiness, application };
}

export async function getVisaChecklistWorkspace(applicationId: string) {
    const [application] = await db.select().from(visaApplications).where(eq(visaApplications.id, applicationId)).limit(1);
    if (!application) throw new DomainCommandError("Visa application not found", "NOT_FOUND", 404);
    const items = await db.select().from(visaChecklistItems).where(eq(visaChecklistItems.visaApplicationId, applicationId)).orderBy(asc(visaChecklistItems.createdAt));
    const activity = await db.select({ id: domainAuditEvents.id, command: domainAuditEvents.command, reason: domainAuditEvents.reason, createdAt: domainAuditEvents.createdAt })
        .from(domainAuditEvents).where(and(eq(domainAuditEvents.entityType, "visa_application"), eq(domainAuditEvents.entityId, applicationId)))
        .orderBy(desc(domainAuditEvents.createdAt)).limit(8);
    return { items, readiness: calculateVisaReadiness(items), applicationVersion: application.version, activity };
}

export async function addVisaChecklistItem(applicationId: string, input: { label: string; required: boolean; dueAt?: string | null }, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [application] = await tx.select().from(visaApplications).where(eq(visaApplications.id, applicationId)).for("update");
        if (!application) throw new DomainCommandError("Visa application not found", "NOT_FOUND", 404);
        const [item] = await tx.insert(visaChecklistItems).values({
            visaApplicationId: applicationId, label: input.label, required: input.required,
            dueAt: input.dueAt ? new Date(input.dueAt) : null,
        }).returning();
        const cached = await cacheReadiness(tx, applicationId);
        await tx.insert(domainAuditEvents).values({
            entityType: "visa_checklist_item", entityId: item.id, command: "add_requirement",
            previousState: {}, newState: { status: item.status, required: item.required, version: item.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, correlationId: context.correlationId,
        });
        return { item, ...cached };
    });
}

export async function executeChecklistCommand(applicationId: string, input: ChecklistCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [application] = await tx.select().from(visaApplications).where(eq(visaApplications.id, applicationId)).for("update");
        if (!application) throw new DomainCommandError("Visa application not found", "NOT_FOUND", 404);
        const [current] = await tx.select().from(visaChecklistItems).where(and(
            eq(visaChecklistItems.id, input.itemId), eq(visaChecklistItems.visaApplicationId, applicationId),
        )).for("update");
        if (!current) throw new DomainCommandError("Checklist item not found for this application", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError("This document changed. Reload and try again.", "STALE_VERSION", 409);
        const nextStatus = nextReviewState(current.status, input.command);
        if (!nextStatus) throw new DomainCommandError(`Cannot ${input.command.replaceAll("_", " ")} a ${current.status} document.`, "CONFLICT", 409);
        const now = new Date();
        const reviewed = input.command === "approve" || input.command === "reject";
        const [item] = await tx.update(visaChecklistItems).set({
            status: nextStatus,
            rejectionReason: input.command === "reject" || input.command === "request_replacement" ? input.reason : input.command === "record_received" ? null : current.rejectionReason,
            reviewedAt: reviewed ? now : null,
            reviewedByAuthUserId: reviewed ? context.actor.authUserId : null,
            version: sql`${visaChecklistItems.version} + 1`, updatedAt: now,
        }).where(and(eq(visaChecklistItems.id, current.id), eq(visaChecklistItems.version, input.expectedVersion))).returning();
        if (!item) throw new DomainCommandError("This document changed. Reload and try again.", "STALE_VERSION", 409);
        const cached = await cacheReadiness(tx, applicationId);
        await tx.insert(domainAuditEvents).values({
            entityType: "visa_checklist_item", entityId: item.id, command: input.command,
            previousState: { status: current.status, version: current.version }, newState: { status: item.status, version: item.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason: input.reason,
            correlationId: context.correlationId,
        });
        return { item, ...cached };
    });
}

export async function executeTravelerDocumentCommand(documentId: string, input: DocumentCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [current] = await tx.select().from(travelerDocuments).where(eq(travelerDocuments.id, documentId)).for("update");
        if (!current) throw new DomainCommandError("Document not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError("This document changed. Reload and try again.", "STALE_VERSION", 409);
        const nextStatus = nextTravelerDocumentState(current.status, input.command);
        if (!nextStatus) throw new DomainCommandError(`Cannot ${input.command.replaceAll("_", " ")} a ${current.status} document.`, "CONFLICT", 409);
        const reviewed = input.command === "approve" || input.command === "reject";
        const now = new Date();
        const [document] = await tx.update(travelerDocuments).set({
            status: nextStatus,
            rejectionReason: ["reject", "request_replacement", "expire"].includes(input.command) ? input.reason : input.command === "record_received" ? null : current.rejectionReason,
            reviewedAt: reviewed ? now : null,
            reviewedByAuthUserId: reviewed ? context.actor.authUserId : null,
            version: sql`${travelerDocuments.version} + 1`, updatedAt: now,
        }).where(and(eq(travelerDocuments.id, documentId), eq(travelerDocuments.version, input.expectedVersion))).returning();
        if (!document) throw new DomainCommandError("This document changed. Reload and try again.", "STALE_VERSION", 409);
        await tx.insert(domainAuditEvents).values({
            entityType: "traveler_document", entityId: documentId, command: input.command,
            previousState: { status: current.status, version: current.version }, newState: { status: document.status, version: document.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason: input.reason,
            correlationId: context.correlationId,
        });
        return document;
    });
}
