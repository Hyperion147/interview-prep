import assert from "node:assert/strict";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../src/db";
import { domainAuditEvents } from "../../src/db/schema/audit";
import { followUps } from "../../src/db/schema/follow-ups";
import { leads } from "../../src/db/schema/leads";
import { visaChecklistItems } from "../../src/db/schema/travelers";
import { visaApplications } from "../../src/db/schema/visas";
import { editFollowUp, executeFollowUpCommand, scheduleFollowUp } from "../../src/lib/domain/follow-ups";
import { editLead, executeLeadCommand } from "../../src/lib/domain/leads";
import { addVisaChecklistItem, executeChecklistCommand } from "../../src/lib/domain/visa-documents";
import { editVisa, executeVisaCommand } from "../../src/lib/domain/visas";

const actor = { authUserId: "11111111-1111-4111-8111-111111111111", role: "admin" as const, recordId: "22222222-2222-4222-8222-222222222222", permissions: ["*"] };
const context = { actor, correlationId: "integration-task-6b" };
const created = { leads: [] as string[], visas: [] as string[] };

after(async () => {
    if (created.visas.length) await db.delete(visaApplications).where(inArray(visaApplications.id, created.visas));
    if (created.leads.length) await db.delete(leads).where(inArray(leads.id, created.leads));
});

async function makeLead() {
    const [lead] = await db.insert(leads).values({ fullName: "Integration Lead", email: "integration@example.test", phone: "+919999999999", destination: "Japan", notes: "keep", travelers: 2, estimatedValue: "5000" }).returning();
    created.leads.push(lead.id); return lead;
}
async function makeVisa() {
    const [visa] = await db.insert(visaApplications).values({ applicantName: "Integration Visa", email: "visa@example.test", phone: "+919999999998", passportNumber: "TEST1234", destinationCountry: "Japan", visaType: "Tourist" }).returning();
    created.visas.push(visa.id); return visa;
}

test("lead PATCH preserves omitted values, explicit null, zero, and rejects stale concurrency", async () => {
    const lead = await makeLead();
    const updated = await editLead(lead.id, lead.version, { notes: null, estimatedValue: "0" });
    assert.equal(updated.fullName, lead.fullName); assert.equal(updated.notes, null); assert.equal(updated.estimatedValue, "0.00");
    const settled = await Promise.allSettled([editLead(lead.id, updated.version, { travelers: 3 }), editLead(lead.id, updated.version, { travelers: 4 })]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(settled.filter((result) => result.status === "rejected").length, 1);
});

test("lead closure cancels pending follow-ups, preserves completed work, syncs next action, and audits atomically", async () => {
    let lead = await makeLead();
    lead = await executeLeadCommand(lead.id, { command: "mark_contacted", expectedVersion: lead.version }, context);
    const pending = await scheduleFollowUp({ leadId: lead.id, title: "Pending", scheduledAt: new Date("2030-01-01T00:00:00Z"), status: "scheduled", channel: "call", priority: "medium", notes: null, outcome: null }, context);
    const completedBase = await scheduleFollowUp({ leadId: lead.id, title: "Completed", scheduledAt: new Date("2029-01-01T00:00:00Z"), status: "scheduled", channel: "email", priority: "low", notes: null, outcome: null }, context);
    await executeFollowUpCommand(completedBase.id, { command: "complete", expectedVersion: completedBase.version, outcome: "Done" }, context);
    const [fresh] = await db.select().from(leads).where(eq(leads.id, lead.id));
    await executeLeadCommand(lead.id, { command: "close_lost", expectedVersion: fresh.version, reason: "Customer cancelled" }, context);
    const rows = await db.select().from(followUps).where(eq(followUps.leadId, lead.id));
    assert.equal(rows.find((row) => row.id === pending.id)?.status, "cancelled");
    assert.equal(rows.find((row) => row.id === completedBase.id)?.status, "completed");
    const [closed] = await db.select().from(leads).where(eq(leads.id, lead.id)); assert.equal(closed.nextFollowUpAt, null);
    const audits = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityType, "lead"), eq(domainAuditEvents.entityId, lead.id)));
    assert.ok(audits.some((event) => event.command === "close_lost"));
});

test("concurrent follow-up completion and reschedule permits one winner and leaves nextFollowUpAt consistent", async () => {
    const lead = await makeLead();
    const follow = await scheduleFollowUp({ leadId: lead.id, title: "Concurrent", scheduledAt: new Date("2030-02-01T00:00:00Z"), status: "scheduled", channel: "whatsapp", priority: "high", notes: null, outcome: null }, context);
    const settled = await Promise.allSettled([
        executeFollowUpCommand(follow.id, { command: "complete", expectedVersion: follow.version, outcome: "Reached" }, context),
        executeFollowUpCommand(follow.id, { command: "reschedule", expectedVersion: follow.version, scheduledAt: "2030-03-01T00:00:00Z", reason: "Later" }, context),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    const [current] = await db.select().from(followUps).where(eq(followUps.id, follow.id));
    const [currentLead] = await db.select().from(leads).where(eq(leads.id, lead.id));
    assert.equal(currentLead.nextFollowUpAt?.toISOString() ?? null, current.status === "scheduled" ? current.scheduledAt.toISOString() : null);
});

test("visa readiness is derived, review persists actor, and completion does not approve the visa", async () => {
    const visa = await makeVisa();
    const required = await addVisaChecklistItem(visa.id, { label: "Passport", required: true }, context);
    const optional = await addVisaChecklistItem(visa.id, { label: "Photo", required: false }, context);
    assert.equal(required.readiness.progress, 0); assert.equal(optional.readiness.required, 1);
    let item = (await executeChecklistCommand(visa.id, { itemId: required.item.id, command: "record_received", expectedVersion: required.item.version }, context)).item;
    item = (await executeChecklistCommand(visa.id, { itemId: item.id, command: "begin_review", expectedVersion: item.version }, context)).item;
    const approved = await executeChecklistCommand(visa.id, { itemId: item.id, command: "approve", expectedVersion: item.version }, context);
    assert.equal(approved.readiness.progress, 100); assert.equal(approved.readiness.readyForSubmission, true);
    assert.equal(approved.item.reviewedByAuthUserId, actor.authUserId); assert.ok(approved.item.reviewedAt);
    const [unchangedVisa] = await db.select().from(visaApplications).where(eq(visaApplications.id, visa.id));
    assert.equal(unchangedVisa.status, "draft");
});

test("document rejection requires valid state, records reason/history, and replacement re-enters review", async () => {
    const visa = await makeVisa();
    const createdItem = await addVisaChecklistItem(visa.id, { label: "Bank statement", required: true }, context);
    let item = (await executeChecklistCommand(visa.id, { itemId: createdItem.item.id, command: "record_received", expectedVersion: createdItem.item.version }, context)).item;
    item = (await executeChecklistCommand(visa.id, { itemId: item.id, command: "begin_review", expectedVersion: item.version }, context)).item;
    const rejected = await executeChecklistCommand(visa.id, { itemId: item.id, command: "reject", expectedVersion: item.version, reason: "Statement is unreadable" }, context);
    assert.equal(rejected.item.rejectionReason, "Statement is unreadable"); assert.equal(rejected.readiness.rejected, 1);
    const replacement = await executeChecklistCommand(visa.id, { itemId: item.id, command: "record_received", expectedVersion: rejected.item.version }, context);
    assert.equal(replacement.item.status, "uploaded"); assert.equal(replacement.item.rejectionReason, null);
    const history = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityType, "visa_checklist_item"), eq(domainAuditEvents.entityId, item.id)));
    assert.ok(history.some((event) => event.command === "reject")); assert.ok(history.length >= 4);
});

test("visa commands enforce readiness, evidence, stale versions, visibility separation, and rollback audit failure", async () => {
    const visa = await makeVisa();
    await assert.rejects(() => executeVisaCommand(visa.id, { command: "begin_internal_review", expectedVersion: visa.version }, context));
    const collecting = await executeVisaCommand(visa.id, { command: "request_documents", expectedVersion: visa.version }, context);
    const published = await executeVisaCommand(visa.id, { command: "publish", expectedVersion: collecting.application.version }, context);
    assert.equal(published.application.status, "document_collection"); assert.equal(published.application.customerVisible, true);
    await assert.rejects(() => editVisa(visa.id, collecting.application.version, { notes: "stale" }));
    const before = published.application;
    await assert.rejects(() => executeVisaCommand(visa.id, { command: "unpublish", expectedVersion: before.version, reason: "rollback test" }, { ...context, actor: { ...actor, authUserId: "not-a-uuid" } }));
    const [afterFailure] = await db.select().from(visaApplications).where(eq(visaApplications.id, visa.id));
    assert.equal(afterFailure.customerVisible, true); assert.equal(afterFailure.version, before.version);
});

test("concurrent document reviews produce one success and one stale conflict", async () => {
    const visa = await makeVisa();
    const added = await addVisaChecklistItem(visa.id, { label: "Photo", required: true }, context);
    let item = (await executeChecklistCommand(visa.id, { itemId: added.item.id, command: "record_received", expectedVersion: added.item.version }, context)).item;
    item = (await executeChecklistCommand(visa.id, { itemId: item.id, command: "begin_review", expectedVersion: item.version }, context)).item;
    const settled = await Promise.allSettled([
        executeChecklistCommand(visa.id, { itemId: item.id, command: "approve", expectedVersion: item.version }, context),
        executeChecklistCommand(visa.id, { itemId: item.id, command: "reject", expectedVersion: item.version, reason: "Blurred" }, context),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(settled.filter((result) => result.status === "rejected").length, 1);
});
