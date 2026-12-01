import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { visaApplications } from "@/db/schema/visas";
import { visaChecklistItems } from "@/db/schema/travelers";
import { DomainCommandError } from "./errors";
import { nextVisaState, type VisaLifecycleCommand, type VisaState } from "./visa-policy";
import { calculateVisaReadiness } from "./visa-readiness";
import type { CommandContext } from "./types";

export type VisaCommand =
    | { command: "request_documents"; expectedVersion: number }
    | { command: "begin_internal_review"; expectedVersion: number }
    | { command: "mark_ready_for_submission"; expectedVersion: number }
    | { command: "record_submission"; expectedVersion: number; evidence: string }
    | { command: "record_decision"; expectedVersion: number; decision: "approved" | "rejected"; evidence: string }
    | { command: "complete"; expectedVersion: number; reason: string }
    | { command: "publish"; expectedVersion: number }
    | { command: "unpublish"; expectedVersion: number; reason: string };

type EditableVisa = Partial<Pick<typeof visaApplications.$inferInsert,
    "applicantName" | "email" | "phone" | "passportNumber" | "destinationCountry" | "visaType" | "applicationValue" | "notes">>;

export async function editVisa(id: string, expectedVersion: number, values: EditableVisa) {
    const [updated] = await db.update(visaApplications).set({
        ...values,
        version: sql`${visaApplications.version} + 1`,
        updatedAt: new Date(),
    }).where(and(eq(visaApplications.id, id), eq(visaApplications.version, expectedVersion))).returning();
    if (!updated) {
        const [exists] = await db.select({ id: visaApplications.id }).from(visaApplications).where(eq(visaApplications.id, id)).limit(1);
        if (!exists) throw new DomainCommandError("Visa application not found", "NOT_FOUND", 404);
        throw new DomainCommandError("This application changed. Reload and try again.", "STALE_VERSION", 409);
    }
    return updated;
}

export async function executeVisaCommand(id: string, input: VisaCommand, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [current] = await tx.select().from(visaApplications).where(eq(visaApplications.id, id)).for("update");
        if (!current) throw new DomainCommandError("Visa application not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError("This application changed. Reload and try again.", "STALE_VERSION", 409);

        const items = await tx.select({ required: visaChecklistItems.required, status: visaChecklistItems.status })
            .from(visaChecklistItems).where(eq(visaChecklistItems.visaApplicationId, id)).for("update");
        const readiness = calculateVisaReadiness(items);
        const isVisibilityCommand = input.command === "publish" || input.command === "unpublish";
        let nextStatus: VisaState = current.status;
        if (!isVisibilityCommand) {
            const lifecycleCommand: VisaLifecycleCommand = input.command === "record_decision"
                ? input.decision === "approved" ? "record_approved" : "record_rejected"
                : input.command;
            const candidate = nextVisaState(current.status, lifecycleCommand);
            if (!candidate) throw new DomainCommandError(`Cannot ${input.command.replaceAll("_", " ")} from ${current.status}.`, "CONFLICT", 409);
            nextStatus = candidate;
        }
        if (input.command === "begin_internal_review" && !readiness.readyForReview)
            throw new DomainCommandError(`Document collection is incomplete: ${readiness.blockers.join("; ")}.`, "BUSINESS_RULE_VIOLATION", 422);
        if (input.command === "mark_ready_for_submission" && !readiness.readyForSubmission)
            throw new DomainCommandError(`Required documents are not approved: ${readiness.blockers.join("; ")}.`, "BUSINESS_RULE_VIOLATION", 422);

        const reason = "reason" in input ? input.reason : "evidence" in input ? input.evidence : null;
        const now = new Date();
        const [updated] = await tx.update(visaApplications).set({
            status: nextStatus,
            ...(input.command === "publish" ? { customerVisible: true } : {}),
            ...(input.command === "unpublish" ? { customerVisible: false } : {}),
            ...(input.command === "record_submission" ? { submittedAt: now } : {}),
            progress: readiness.progress,
            documentStatus: readiness.documentStatus,
            version: sql`${visaApplications.version} + 1`,
            updatedAt: now,
        }).where(and(eq(visaApplications.id, id), eq(visaApplications.version, input.expectedVersion))).returning();
        if (!updated) throw new DomainCommandError("This application changed. Reload and try again.", "STALE_VERSION", 409);
        await tx.insert(domainAuditEvents).values({
            entityType: "visa_application", entityId: id, command: input.command,
            previousState: { status: current.status, customerVisible: current.customerVisible, version: current.version },
            newState: { status: updated.status, customerVisible: updated.customerVisible, version: updated.version },
            actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role,
            reason, correlationId: context.correlationId,
        });
        return { application: updated, readiness };
    });
}
