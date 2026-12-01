import assert from "node:assert/strict";
import test from "node:test";
import { nextLeadState } from "../src/lib/domain/lead-policy";
import { canTransitionFollowUp } from "../src/lib/domain/follow-up-policy";
import { leadCommandSchema, updateLeadSchema } from "../src/lib/validation/leads";
import { followUpCommandSchema, updateFollowUpSchema } from "../src/lib/validation/follow-ups";
import { nextReviewState, nextTravelerDocumentState, nextVisaState } from "../src/lib/domain/visa-policy";
import { calculateVisaReadiness } from "../src/lib/domain/visa-readiness";
import { visaCommandSchema, updateVisaSchema } from "../src/lib/validation/visas";
import { checklistItemSchema, updateDocumentSchema } from "../src/lib/validation/travelers";
import { nextAgentState } from "../src/lib/domain/agent-policy";
import { nextTravelerGroupState } from "../src/lib/domain/traveler-policy";
import { agentCommandSchema, updateAgentSchema } from "../src/lib/validation/agents";
import { conversationCommandSchema, whatsappSettingsSchema } from "../src/lib/validation/communications";
import { travelerGroupCommandSchema, updateTravelerGroupSchema } from "../src/lib/validation/travelers";
import { summarizeLeadPipeline, summarizeOutstandingTasks } from "../src/lib/dashboard-metrics";

test("lead transition table permits only explicit lifecycle paths", () => {
    assert.equal(nextLeadState("new", "mark_contacted"), "contacted");
    assert.equal(nextLeadState("contacted", "qualify"), "qualified");
    assert.equal(nextLeadState("qualified", "close_lost"), "lost");
    assert.equal(nextLeadState("lost", "reopen"), "new");
    assert.equal(nextLeadState("qualified", "proposal_created"), "proposal_sent");
    assert.equal(nextLeadState("proposal_sent", "booking_confirmed"), "won");
    assert.equal(nextLeadState("new", "qualify"), null);
    assert.equal(nextLeadState("won", "close_lost"), null);
    assert.equal(nextLeadState("proposal_sent", "reopen"), null);
});

test("lost and reopened lead commands require reasons and versions", () => {
    assert.equal(leadCommandSchema.safeParse({ command: "close_lost", expectedVersion: 1 }).success, false);
    assert.equal(leadCommandSchema.safeParse({ command: "close_lost", expectedVersion: 1, reason: "Customer chose another agency" }).success, true);
    assert.equal(leadCommandSchema.safeParse({ command: "reopen", expectedVersion: 0, reason: "Customer returned" }).success, false);
});

test("ordinary lead PATCH cannot edit lifecycle or derived fields", () => {
    assert.equal(updateLeadSchema.safeParse({ expectedVersion: 1, status: "won" }).success, false);
    assert.equal(updateLeadSchema.safeParse({ expectedVersion: 1, version: 99, notes: "x" }).success, false);
    assert.equal(updateLeadSchema.safeParse({ expectedVersion: 1, notes: null, estimatedValue: 0 }).success, true);
});

test("follow-up transition table prevents silent terminal-state changes", () => {
    assert.equal(canTransitionFollowUp("scheduled", "complete"), true);
    assert.equal(canTransitionFollowUp("missed", "reschedule"), true);
    assert.equal(canTransitionFollowUp("completed", "complete"), false);
    assert.equal(canTransitionFollowUp("cancelled", "reschedule"), false);
    assert.equal(canTransitionFollowUp("completed", "reopen"), true);
});

test("follow-up commands require outcomes or reasons", () => {
    assert.equal(followUpCommandSchema.safeParse({ command: "complete", expectedVersion: 1 }).success, false);
    assert.equal(followUpCommandSchema.safeParse({ command: "complete", expectedVersion: 1, outcome: "Customer requested a quote" }).success, true);
    assert.equal(followUpCommandSchema.safeParse({ command: "cancel", expectedVersion: 1, reason: "Lead closed" }).success, true);
});

test("ordinary follow-up PATCH cannot change lifecycle or schedule", () => {
    assert.equal(updateFollowUpSchema.safeParse({ expectedVersion: 1, status: "completed" }).success, false);
    assert.equal(updateFollowUpSchema.safeParse({ expectedVersion: 1, scheduledAt: "2027-01-01T10:00" }).success, false);
    assert.equal(updateFollowUpSchema.safeParse({ expectedVersion: 1, priority: "high", notes: null }).success, true);
});

test("visa lifecycle commands are explicit and ordinary PATCH is non-lifecycle", () => {
    assert.equal(nextVisaState("draft", "request_documents"), "document_collection");
    assert.equal(nextVisaState("document_collection", "begin_internal_review"), "internal_review");
    assert.equal(nextVisaState("internal_review", "mark_ready_for_submission"), "ready_for_submission");
    assert.equal(nextVisaState("draft", "record_submission"), null);
    assert.equal(updateVisaSchema.safeParse({ expectedVersion: 1, status: "approved" }).success, false);
    assert.equal(updateVisaSchema.safeParse({ expectedVersion: 1, progress: 100 }).success, false);
    assert.equal(visaCommandSchema.safeParse({ command: "record_submission", expectedVersion: 1 }).success, false);
    assert.equal(visaCommandSchema.safeParse({ command: "record_submission", expectedVersion: 1, evidence: "Provider reference ABC" }).success, true);
});

test("document review commands enforce intermediate review and meaningful reasons", () => {
    assert.equal(nextReviewState("missing", "record_received"), "uploaded");
    assert.equal(nextReviewState("uploaded", "approve"), null);
    assert.equal(nextReviewState("under_review", "approve"), "approved");
    assert.equal(nextTravelerDocumentState("approved", "expire"), "expired");
    assert.equal(checklistItemSchema.safeParse({ itemId: "123e4567-e89b-12d3-a456-426614174000", command: "reject", expectedVersion: 1 }).success, false);
    assert.equal(updateDocumentSchema.safeParse({ command: "reject", expectedVersion: 1, reason: "Image is unreadable" }).success, true);
});

test("visa readiness excludes optional items and never treats an empty checklist as complete", () => {
    const empty = calculateVisaReadiness([]);
    assert.equal(empty.progress, 0);
    assert.equal(empty.readyForSubmission, false);
    const readiness = calculateVisaReadiness([
        { required: true, status: "approved" },
        { required: true, status: "rejected" },
        { required: false, status: "missing" },
    ]);
    assert.equal(readiness.required, 2);
    assert.equal(readiness.approved, 1);
    assert.equal(readiness.rejected, 1);
    assert.equal(readiness.progress, 50);
    assert.equal(readiness.readyForSubmission, false);
});

test("agent lifecycle and permission changes require explicit commands", () => {
    assert.equal(nextAgentState("invited", "activate"), "active");
    assert.equal(nextAgentState("active", "suspend"), "suspended");
    assert.equal(nextAgentState("suspended", "reactivate"), "active");
    assert.equal(nextAgentState("invited", "suspend"), null);
    assert.equal(updateAgentSchema.safeParse({ expectedVersion: 1, status: "suspended" }).success, false);
    assert.equal(agentCommandSchema.safeParse({ command: "suspend", expectedVersion: 1 }).success, false);
});

test("traveler group lifecycle is not editable through ordinary PATCH", () => {
    assert.equal(nextTravelerGroupState("prospect", "activate"), "active");
    assert.equal(nextTravelerGroupState("active", "complete"), "completed");
    assert.equal(nextTravelerGroupState("active", "archive"), null);
    assert.equal(updateTravelerGroupSchema.safeParse({ expectedVersion: 1, status: "cancelled" }).success, false);
    assert.equal(travelerGroupCommandSchema.safeParse({ command: "archive", expectedVersion: 1 }).success, false);
});

test("conversation commands separate assignment, read state, handoff and resolution", () => {
    assert.equal(conversationCommandSchema.safeParse({ command: "resolve", expectedVersion: 1 }).success, false);
    assert.equal(conversationCommandSchema.safeParse({ command: "resolve", expectedVersion: 1, reason: "Request handled" }).success, true);
    assert.equal(conversationCommandSchema.safeParse({ command: "assign", expectedVersion: 1, agentId: "bad", reason: "Owner" }).success, false);
});

test("global messaging policy changes require a version and reason", () => {
    assert.equal(whatsappSettingsSchema.safeParse({ enabled: true }).success, false);
    assert.equal(whatsappSettingsSchema.safeParse({ enabled: true, expectedVersion: 1, reason: "Approved supervised rollout" }).success, true);
});

test("dashboard metrics separate estimates, closed opportunities, and outstanding work", () => {
    const leads = summarizeLeadPipeline([
        { status: "qualified", estimatedValue: "1000" },
        { status: "won", estimatedValue: "9000" },
        { status: "lost", estimatedValue: "5000" },
    ]);
    assert.equal(leads.active.length, 1);
    assert.equal(leads.estimatedOpenValue, 1000);

    const tasks = summarizeOutstandingTasks([
        { status: "scheduled", category: "sales", scheduledAt: new Date("2030-01-09T10:00:00Z") },
        { status: "scheduled", category: "operations", scheduledAt: new Date("2030-01-10T10:00:00Z") },
        { status: "completed", category: "sales", scheduledAt: new Date("2030-01-10T10:00:00Z") },
        { status: "scheduled", category: "sales", scheduledAt: new Date("2030-01-01T10:00:00Z") },
    ], new Date("2030-01-10T12:00:00Z"));
    assert.equal(tasks.scheduled.length, 3);
    assert.equal(tasks.overdue.length, 2);
    assert.equal(tasks.dueToday.length, 1);
    assert.equal(tasks.operations.length, 1);
});
