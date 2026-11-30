import assert from "node:assert/strict";
import test from "node:test";
import { nextLeadState } from "../src/lib/domain/lead-policy";
import { canTransitionFollowUp } from "../src/lib/domain/follow-up-policy";
import { leadCommandSchema, updateLeadSchema } from "../src/lib/validation/leads";
import { followUpCommandSchema, updateFollowUpSchema } from "../src/lib/validation/follow-ups";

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
