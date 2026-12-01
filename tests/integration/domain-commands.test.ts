import assert from "node:assert/strict";
import { after, test } from "node:test";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../../src/db";
import { domainAuditEvents } from "../../src/db/schema/audit";
import { followUps } from "../../src/db/schema/follow-ups";
import { leads } from "../../src/db/schema/leads";
import { visaApplications } from "../../src/db/schema/visas";
import { agents } from "../../src/db/schema/auth";
import { travelerDocuments, travelerGroups, travelers } from "../../src/db/schema/travelers";
import { crmAutomationSettings, leadActivities, leadAutomation, whatsappMessages } from "../../src/db/schema/whatsapp";
import { tripWorkflow } from "../../src/db/schema/trip-workflow";
import { travelPackages } from "../../src/db/schema/packages";
import { customerAuthIdentities, customerContactPoints, customers } from "../../src/db/schema/customers";
import { executeFollowUpCommand, scheduleFollowUp } from "../../src/lib/domain/follow-ups";
import { editLead, executeLeadCommand } from "../../src/lib/domain/leads";
import { addVisaChecklistItem, executeChecklistCommand } from "../../src/lib/domain/visa-documents";
import { editVisa, executeVisaCommand } from "../../src/lib/domain/visas";
import { executeAgentCommand } from "../../src/lib/domain/agents";
import { createConversationNote, executeConversationCommand, recordInboundConversation } from "../../src/lib/domain/conversations";
import { createPackage, editPackage, executePackageCommand } from "../../src/lib/domain/packages";
import { editTraveler, executeTravelerGroupCommand } from "../../src/lib/domain/travelers";
import { acceptTripProposal, confirmTripBooking, createTripProposal, reviseTripProposal } from "../../src/lib/domain/trips";
import { createCustomer, linkCustomerAuthIdentity } from "../../src/lib/domain/customers";
import { resolveCustomerIdentity } from "../../src/lib/customer-identity/resolution";

const actor = { authUserId: "11111111-1111-4111-8111-111111111111", role: "admin" as const, recordId: "22222222-2222-4222-8222-222222222222", permissions: ["*"] };
const context = { actor, correlationId: "integration-task-6b" };
const created = { leads: [] as string[], visas: [] as string[], agents: [] as string[], groups: [] as string[], packages: [] as string[], customers: [] as string[] };

after(async () => {
    if (created.packages.length) await db.delete(travelPackages).where(inArray(travelPackages.id, created.packages));
    if (created.visas.length) await db.delete(visaApplications).where(inArray(visaApplications.id, created.visas));
    if (created.groups.length) await db.delete(travelerGroups).where(inArray(travelerGroups.id, created.groups));
    if (created.agents.length) await db.delete(agents).where(inArray(agents.id, created.agents));
    if (created.leads.length) await db.delete(leads).where(inArray(leads.id, created.leads));
    if (created.customers.length) {
        await db.delete(customerAuthIdentities).where(inArray(customerAuthIdentities.customerId, created.customers));
        await db.delete(customerContactPoints).where(inArray(customerContactPoints.customerId, created.customers));
        await db.delete(customers).where(inArray(customers.id, created.customers));
    }
});

const packageInput = {
    name: "Integration Japan Explorer",
    category: "international" as const,
    country: "Japan",
    state: "Tokyo",
    city: "Tokyo",
    description: "A controlled package lifecycle integration fixture.",
    region: "East Asia",
    imageUrl: "https://example.test/japan.jpg",
    hotel: "Test Hotel",
    rating: 4.5,
    features: ["Breakfast"],
    durationDays: 5,
    durationNights: 4,
    price: 125000,
};

async function makeAgent(status: "invited" | "active" | "suspended" = "active", permissions = ["customers:write", "conversations:write"]) {
    const [agent] = await db.insert(agents).values({ email: `agent-${crypto.randomUUID()}@example.test`, fullName: "Integration Agent", status, permissions }).returning();
    created.agents.push(agent.id); return agent;
}

async function makeGroup(agentId?: string | null) {
    const [group] = await db.insert(travelerGroups).values({ name: "Integration Travelers", customerEmail: `group-${crypto.randomUUID()}@example.test`, assignedAgentId: agentId ?? null }).returning();
    created.groups.push(group.id); return group;
}

async function makeLead() {
    const [lead] = await db.insert(leads).values({ fullName: "Integration Lead", email: "integration@example.test", phone: "+919999999999", destination: "Japan", notes: "keep", travelers: 2, estimatedValue: "5000" }).returning();
    created.leads.push(lead.id); return lead;
}
async function makeQualifiedLead() {
    const lead = await makeLead();
    const [qualified] = await db.update(leads).set({ status: "qualified" }).where(eq(leads.id, lead.id)).returning();
    return qualified;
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
    await assert.rejects(() => scheduleFollowUp({ leadId: lead.id, title: "Too late", scheduledAt: new Date("2031-01-01T00:00:00Z"), status: "scheduled", channel: "call", priority: "medium", notes: null, outcome: null }, context));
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

test("proposal revisions invalidate stale acceptance and preserve exact accepted terms", async () => {
    const lead = await makeQualifiedLead();
    const createdProposal = await createTripProposal(lead.id, lead.version, { itinerary: "Tokyo v1", total: 100000, dueAt: "2030-05-01T00:00:00Z" }, context);
    const revised = await reviseTripProposal(lead.id, createdProposal.trip.version, createdProposal.trip.proposalRevision, { itinerary: "Tokyo v2", total: 120000, dueAt: "2030-05-15T00:00:00Z" }, context);
    const customer = { actor: { authUserId: "33333333-3333-4333-8333-333333333333", verifiedEmail: lead.email }, correlationId: "accept-revision" };
    await assert.rejects(() => acceptTripProposal(lead.id, createdProposal.trip.version, createdProposal.trip.proposalRevision, customer));
    const accepted = await acceptTripProposal(lead.id, revised.version, revised.proposalRevision, customer);
    assert.equal(accepted.stage, "accepted"); assert.equal(accepted.acceptedRevision, 2); assert.ok(accepted.acceptedAt);
    assert.equal(accepted.itinerary, "Tokyo v2"); assert.equal(accepted.total, 120000);
});

test("acceptance enforces customer ownership, lead eligibility, and revision concurrency", async () => {
    const lead = await makeQualifiedLead();
    const proposal = await createTripProposal(lead.id, lead.version, { itinerary: "Hokkaido", total: 110000, dueAt: "2030-05-20T00:00:00Z" }, context);
    await assert.rejects(() => acceptTripProposal(lead.id, proposal.trip.version, 1, { actor: { authUserId: "66666666-6666-4666-8666-666666666666", verifiedEmail: "other@example.test" } }));
    const settled = await Promise.allSettled([
        acceptTripProposal(lead.id, proposal.trip.version, 1, { actor: { authUserId: "66666666-6666-4666-8666-666666666666", verifiedEmail: lead.email } }),
        reviseTripProposal(lead.id, proposal.trip.version, 1, { itinerary: "Hokkaido revised", total: 115000, dueAt: "2030-05-25T00:00:00Z" }, context),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    const [current] = await db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, lead.id));
    assert.ok((current.stage === "accepted" && current.acceptedRevision === 1 && current.proposalRevision === 1) || (current.stage === "proposed" && current.acceptedRevision === null && current.proposalRevision === 2));
});

test("booking confirmation wins the lead, classifies work, and is idempotent under concurrency", async () => {
    const lead = await makeQualifiedLead();
    const proposal = await createTripProposal(lead.id, lead.version, { itinerary: "Osaka", total: 90000, dueAt: "2030-06-01T00:00:00Z" }, context);
    const customer = { actor: { authUserId: "44444444-4444-4444-8444-444444444444", verifiedEmail: lead.email } };
    const accepted = await acceptTripProposal(lead.id, proposal.trip.version, 1, customer);
    const [completedSales] = await db.insert(followUps).values({ leadId: lead.id, title: "Historic call", scheduledAt: new Date("2029-01-01T00:00:00Z"), status: "completed", category: "sales", completedAt: new Date("2029-01-01T01:00:00Z") }).returning();
    const [unclassified] = await db.insert(followUps).values({ leadId: lead.id, title: "Legacy work", scheduledAt: new Date("2030-01-01T00:00:00Z"), category: "unclassified" }).returning();
    const settled = await Promise.allSettled([
        confirmTripBooking(lead.id, accepted.version, context),
        confirmTripBooking(lead.id, accepted.version, context),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    const [trip] = await db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, lead.id));
    const [won] = await db.select().from(leads).where(eq(leads.id, lead.id));
    const tasks = await db.select().from(followUps).where(eq(followUps.leadId, lead.id));
    assert.equal(trip.stage, "booked"); assert.equal(won.status, "won"); assert.equal(won.nextFollowUpAt, null);
    assert.equal(tasks.filter((task) => task.category === "operations").length, 3);
    assert.equal(new Set(tasks.filter((task) => task.category === "operations").map((task) => task.generationKey)).size, 3);
    assert.equal(tasks.find((task) => task.id === completedSales.id)?.status, "completed");
    assert.equal(tasks.find((task) => task.id === unclassified.id)?.status, "scheduled");
    await assert.rejects(() => confirmTripBooking(lead.id, accepted.version, context));
});

test("booking confirmation and lead closure cannot commit an inconsistent combination", async () => {
    const lead = await makeQualifiedLead();
    const proposal = await createTripProposal(lead.id, lead.version, { itinerary: "Nagoya", total: 95000, dueAt: "2030-06-20T00:00:00Z" }, context);
    const accepted = await acceptTripProposal(lead.id, proposal.trip.version, 1, { actor: { authUserId: "77777777-7777-4777-8777-777777777777", verifiedEmail: lead.email } });
    const [freshLead] = await db.select().from(leads).where(eq(leads.id, lead.id));
    const settled = await Promise.allSettled([
        confirmTripBooking(lead.id, accepted.version, context),
        executeLeadCommand(lead.id, { command: "close_lost", expectedVersion: freshLead.version, reason: "Customer withdrew" }, context),
    ]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
    const [[currentLead], [trip]] = await Promise.all([
        db.select().from(leads).where(eq(leads.id, lead.id)),
        db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, lead.id)),
    ]);
    assert.ok((currentLead.status === "won" && trip.stage === "booked") || (currentLead.status === "lost" && trip.stage === "accepted"));
});

test("task policy allows operations only for confirmed bookings and keeps sales closed", async () => {
    const openLead = await makeQualifiedLead();
    await assert.rejects(() => scheduleFollowUp({ leadId: openLead.id, title: "Premature ops", scheduledAt: new Date("2030-01-01T00:00:00Z"), status: "scheduled", channel: "call", priority: "medium", category: "operations", notes: null, outcome: null }, context));
    const proposal = await createTripProposal(openLead.id, openLead.version, { itinerary: "Kyoto", total: 80000, dueAt: "2030-07-01T00:00:00Z" }, context);
    const accepted = await acceptTripProposal(openLead.id, proposal.trip.version, 1, { actor: { authUserId: "55555555-5555-4555-8555-555555555555", verifiedEmail: openLead.email } });
    await confirmTripBooking(openLead.id, accepted.version, context);
    await assert.rejects(() => scheduleFollowUp({ leadId: openLead.id, title: "Closed sale", scheduledAt: new Date("2030-01-01T00:00:00Z"), status: "scheduled", channel: "call", priority: "medium", category: "sales", notes: null, outcome: null }, context));
    const operational = await scheduleFollowUp({ leadId: openLead.id, title: "Manual operational review", scheduledAt: new Date("2030-01-01T00:00:00Z"), status: "scheduled", channel: "call", priority: "medium", category: "operations", notes: null, outcome: null }, context);
    assert.equal(operational.category, "operations");
});

test("proposal creation rolls back trip, task, lead state, and audit when audit attribution fails", async () => {
    const lead = await makeQualifiedLead();
    await assert.rejects(() => createTripProposal(lead.id, lead.version, { itinerary: "Rollback", total: 70000, dueAt: "2030-08-01T00:00:00Z" }, { ...context, actor: { ...actor, authUserId: "not-a-uuid" } }));
    const [unchanged] = await db.select().from(leads).where(eq(leads.id, lead.id));
    assert.equal(unchanged.status, "qualified");
    assert.equal((await db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, lead.id))).length, 0);
    assert.equal((await db.select().from(followUps).where(eq(followUps.leadId, lead.id))).length, 0);
    assert.equal((await db.select().from(domainAuditEvents).where(eq(domainAuditEvents.entityId, lead.id))).length, 0);
});

test("booking rolls back sales closure and partial task generation on task or audit failure", async () => {
    const prepare = async () => {
        const lead = await makeQualifiedLead();
        const proposal = await createTripProposal(lead.id, lead.version, { itinerary: "Atomic booking", total: 125000, dueAt: "2030-09-01T00:00:00Z" }, context);
        const trip = await acceptTripProposal(lead.id, proposal.trip.version, 1, { actor: { authUserId: crypto.randomUUID(), verifiedEmail: lead.email } });
        return { lead, trip };
    };
    const taskFailure = await prepare();
    await db.insert(followUps).values({ title: "Collision sentinel", scheduledAt: new Date("2030-01-01T00:00:00Z"), category: "operations", generationKey: `trip:${taskFailure.lead.id}:booking:travel-requirements-review` });
    await assert.rejects(() => confirmTripBooking(taskFailure.lead.id, taskFailure.trip.version, context));
    const [[taskTrip], [taskLead], taskRows] = await Promise.all([
        db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, taskFailure.lead.id)),
        db.select().from(leads).where(eq(leads.id, taskFailure.lead.id)),
        db.select().from(followUps).where(eq(followUps.leadId, taskFailure.lead.id)),
    ]);
    assert.equal(taskTrip.stage, "accepted"); assert.equal(taskLead.status, "proposal_sent");
    assert.equal(taskRows.filter((task) => task.category === "operations").length, 0);
    assert.ok(taskRows.some((task) => task.id === taskTrip.reminderId && task.status === "scheduled"));

    const auditFailure = await prepare();
    await assert.rejects(() => confirmTripBooking(auditFailure.lead.id, auditFailure.trip.version, { ...context, actor: { ...actor, authUserId: "not-a-uuid" } }));
    const [[auditTrip], [auditLead], auditTasks] = await Promise.all([
        db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, auditFailure.lead.id)),
        db.select().from(leads).where(eq(leads.id, auditFailure.lead.id)),
        db.select().from(followUps).where(eq(followUps.leadId, auditFailure.lead.id)),
    ]);
    assert.equal(auditTrip.stage, "accepted"); assert.equal(auditLead.status, "proposal_sent");
    assert.equal(auditTasks.filter((task) => task.category === "operations").length, 0);
    assert.ok(auditTasks.some((task) => task.id === auditTrip.reminderId && task.status === "scheduled"));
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

test("agent suspension is audited and atomically reassigns supported active work", async () => {
    const owner = await makeAgent(); const replacement = await makeAgent(); const group = await makeGroup(owner.id); const lead = await makeLead();
    await db.insert(leadAutomation).values({ leadId: lead.id, assignedAgentId: owner.id });
    const result = await executeAgentCommand(owner.id, { command: "suspend", expectedVersion: owner.version, reason: "Extended leave", replacementAgentId: replacement.id }, context);
    assert.equal(result.agent.status, "suspended"); assert.equal(result.effects.travelerGroups, 1); assert.equal(result.effects.conversations, 1);
    const [changedGroup] = await db.select().from(travelerGroups).where(eq(travelerGroups.id, group.id));
    const [changedConversation] = await db.select().from(leadAutomation).where(eq(leadAutomation.leadId, lead.id));
    assert.equal(changedGroup.assignedAgentId, replacement.id); assert.equal(changedConversation.assignedAgentId, replacement.id);
    const audit = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityType, "agent"), eq(domainAuditEvents.entityId, owner.id)));
    assert.ok(audit.some((event) => event.command === "suspend"));
});

test("agent activation rejects invalid repeats and self privilege escalation", async () => {
    const invited = await makeAgent("invited", []);
    const activated = await executeAgentCommand(invited.id, { command: "activate", expectedVersion: invited.version }, context);
    assert.equal(activated.agent.status, "active");
    await assert.rejects(() => executeAgentCommand(invited.id, { command: "activate", expectedVersion: activated.agent.version }, context));
    const self = await db.insert(agents).values({ authUserId: actor.authUserId, email: `self-${crypto.randomUUID()}@example.test`, fullName: "Self Agent", status: "active", permissions: [] }).returning();
    created.agents.push(self[0].id);
    await assert.rejects(() => executeAgentCommand(self[0].id, { command: "update_permissions", expectedVersion: self[0].version, permissions: ["agents:manage"], reason: "Self grant" }, context));
});

test("inactive agents cannot receive conversations and suspension wins assignment races safely", async () => {
    const target = await makeAgent(); const lead = await makeLead(); await db.insert(leadAutomation).values({ leadId: lead.id });
    const assignment = executeConversationCommand(lead.id, { command: "assign", expectedVersion: 1, agentId: target.id, reason: "Queue ownership" }, context);
    const suspension = executeAgentCommand(target.id, { command: "suspend", expectedVersion: target.version, reason: "Access review" }, context);
    await Promise.allSettled([assignment, suspension]);
    const [[currentAgent], [conversation]] = await Promise.all([db.select().from(agents).where(eq(agents.id, target.id)), db.select().from(leadAutomation).where(eq(leadAutomation.leadId, lead.id))]);
    assert.equal(currentAgent.status, "suspended"); assert.notEqual(conversation.assignedAgentId, target.id);
    await assert.rejects(() => executeConversationCommand(lead.id, { command: "assign", expectedVersion: conversation.version, agentId: target.id, reason: "Invalid target" }, context));
});

test("traveler archive is blocked by outstanding documents and cross-parent writes fail", async () => {
    const group = await makeGroup(); const other = await makeGroup();
    const [traveler] = await db.insert(travelers).values({ groupId: group.id, fullName: "Traveler One" }).returning();
    await db.insert(travelerDocuments).values({ travelerId: traveler.id, type: "passport", label: "Passport" });
    await assert.rejects(() => executeTravelerGroupCommand(group.id, { command: "archive", expectedVersion: group.version, reason: "No longer travelling" }, context));
    await assert.rejects(() => editTraveler(other.id, traveler.id, traveler.version, { fullName: "Cross parent" }));
    const settled = await Promise.allSettled([editTraveler(group.id, traveler.id, traveler.version, { fullName: "First" }), editTraveler(group.id, traveler.id, traveler.version, { fullName: "Second" })]);
    assert.equal(settled.filter((result) => result.status === "fulfilled").length, 1);
});

test("duplicate inbound messages are idempotent and inbound reopens resolved conversations", async () => {
    const lead = await makeLead(); await db.insert(leadAutomation).values({ leadId: lead.id, inboxStatus: "done" });
    const id = `integration-${crypto.randomUUID()}`; const receivedAt = new Date();
    const first = await recordInboundConversation({ id, leadId: lead.id, body: "I need a person", receivedAt, handoff: true, handoffReason: "Customer requested staff" });
    const duplicate = await recordInboundConversation({ id, leadId: lead.id, body: "I need a person", receivedAt, handoff: true });
    assert.equal(first.duplicate, false); assert.equal(duplicate.duplicate, true);
    const [conversation] = await db.select().from(leadAutomation).where(eq(leadAutomation.leadId, lead.id));
    assert.equal(conversation.inboxStatus, "open"); assert.equal(conversation.handoffRequired, true); assert.equal(conversation.handoffReason, "Customer requested staff");
    assert.equal((await db.select().from(whatsappMessages).where(eq(whatsappMessages.id, id))).length, 1);
    const audits = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityType, "conversation"), eq(domainAuditEvents.entityId, lead.id)));
    assert.equal(audits.filter((event) => event.command === "request_handoff").length, 1);
});

test("package lifecycle is versioned, audited, non-destructive, and stale-safe", async () => {
    const draft = await createPackage(packageInput, context);
    created.packages.push(draft.id);
    assert.equal(draft.status, "draft");
    const published = await executePackageCommand(
        draft.id,
        { command: "publish", expectedVersion: draft.version },
        context,
    );
    assert.equal(published.status, "active");
    const edits = await Promise.allSettled([
        editPackage(draft.id, { expectedVersion: published.version, hotel: "First hotel" }, context),
        editPackage(draft.id, { expectedVersion: published.version, hotel: "Second hotel" }, context),
    ]);
    assert.equal(edits.filter((result) => result.status === "fulfilled").length, 1);
    const [current] = await db.select().from(travelPackages).where(eq(travelPackages.id, draft.id));
    const retired = await executePackageCommand(
        draft.id,
        { command: "retire", expectedVersion: current.version, reason: "Season no longer offered" },
        context,
    );
    assert.equal(retired.status, "retired");
    assert.equal(retired.retirementReason, "Season no longer offered");
    await assert.rejects(() =>
        editPackage(draft.id, { expectedVersion: retired.version, hotel: "Forbidden edit" }, context),
    );
    await assert.rejects(() =>
        executePackageCommand(draft.id, { command: "publish", expectedVersion: retired.version }, context),
    );
    const audits = await db.select().from(domainAuditEvents).where(and(
        eq(domainAuditEvents.entityType, "package"),
        eq(domainAuditEvents.entityId, draft.id),
    ));
    assert.ok(audits.some((event) => event.command === "create_draft"));
    assert.ok(audits.some((event) => event.command === "publish"));
    assert.ok(audits.some((event) => event.command === "retire"));
});

test("conversation notes are independently appendable, attributed, audited, and message-neutral", async () => {
    const lead = await makeLead();
    await db.insert(leadAutomation).values({ leadId: lead.id });
    const beforeMessages = await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id));
    const [beforeAutomation] = await db.select().from(leadAutomation).where(eq(leadAutomation.leadId, lead.id));
    const notes = await Promise.all([
        createConversationNote(lead.id, "First internal note", context),
        createConversationNote(lead.id, "Second internal note", context),
    ]);
    assert.equal(notes.length, 2);
    assert.ok(notes.every((note) => note.createdByAuthUserId === actor.authUserId));
    const stored = await db.select().from(leadActivities).where(and(
        eq(leadActivities.leadId, lead.id),
        eq(leadActivities.kind, "note"),
    ));
    assert.equal(stored.length, 2);
    const audits = await db.select().from(domainAuditEvents).where(eq(domainAuditEvents.entityType, "conversation_note"));
    const noteAudits = audits.filter((event) => notes.some((note) => note.id === event.entityId));
    assert.equal(noteAudits.length, 2);
    assert.ok(noteAudits.every((event) => !JSON.stringify(event).includes("internal note")));
    assert.deepEqual(await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id)), beforeMessages);
    const [afterAutomation] = await db.select().from(leadAutomation).where(eq(leadAutomation.leadId, lead.id));
    assert.deepEqual(afterAutomation, beforeAutomation);

    await assert.rejects(() => createConversationNote(
        lead.id,
        "Must roll back with invalid actor",
        { ...context, actor: { ...actor, authUserId: "not-a-uuid" } },
    ));
    const failed = await db.select().from(leadActivities).where(and(
        eq(leadActivities.leadId, lead.id),
        eq(leadActivities.body, "Must roll back with invalid actor"),
    ));
    assert.equal(failed.length, 0);
});

test("new messaging automation records fail closed by default", async () => {
    const lead = await makeLead();
    const [automation] = await db.insert(leadAutomation).values({ leadId: lead.id }).returning();
    assert.equal(automation.autoReplyEnabled, false);
    const [settings] = await db.insert(crmAutomationSettings).values({ id: `test-${crypto.randomUUID()}` }).returning();
    assert.equal(settings.whatsappAutoReplyEnabled, false);
    await db.delete(crmAutomationSettings).where(eq(crmAutomationSettings.id, settings.id));
});

test("customers exist without accounts or email and support shared contact evidence", async () => {
    const first = await createCustomer({ displayName: "Customer One", creationSource: "staff", contacts: [{ type: "phone", value: "+1 202 555 0111", source: "staff", primary: true }] }, context);
    const second = await createCustomer({ displayName: "Customer Two", creationSource: "staff", contacts: [{ type: "phone", value: "+1 202 555 0111", source: "observed", primary: true }] }, context);
    const third = await createCustomer({ displayName: "No Contact Customer", creationSource: "staff" }, context);
    created.customers.push(first.id, second.id, third.id);
    const matches = await resolveCustomerIdentity([{ type: "phone", value: "+12025550111" }]);
    assert.equal(matches.outcome, "multiple");
    const [lead] = await db.insert(leads).values({ customerId: first.id, fullName: "Repeat Enquiry", email: "snapshot@example.test", phone: "+12025550111", destination: "Rome" }).returning();
    created.leads.push(lead.id);
    const [another] = await db.insert(leads).values({ customerId: first.id, fullName: "Second Enquiry", email: "new@example.test", phone: "+12025550111", destination: "Paris" }).returning();
    created.leads.push(another.id);
    assert.equal((await db.select().from(leads).where(eq(leads.customerId, first.id))).length, 2);
});

test("authentication subjects link once, fail closed on conflict, and audit atomically", async () => {
    const first = await createCustomer({ displayName: "Linked Customer", creationSource: "staff" }, context);
    const second = await createCustomer({ displayName: "Conflicting Customer", creationSource: "staff" }, context);
    created.customers.push(first.id, second.id);
    const authUserId = crypto.randomUUID();
    const link = await linkCustomerAuthIdentity(first.id, { authUserId, source: "staff", reason: "Verified by administrator" }, context);
    const repeat = await linkCustomerAuthIdentity(first.id, { authUserId, source: "staff", reason: "Idempotent retry" }, context);
    assert.equal(repeat.id, link.id);
    await assert.rejects(() => linkCustomerAuthIdentity(second.id, { authUserId, source: "staff", reason: "Conflicting claim" }, context));
    assert.equal((await db.select().from(customerAuthIdentities).where(eq(customerAuthIdentities.providerSubject, authUserId))).length, 1);
    const audits = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityId, first.id), eq(domainAuditEvents.command, "link_auth_identity")));
    assert.equal(audits.length, 1);
    assert.equal(JSON.stringify(audits).includes(authUserId), false);
    const before = await db.select({ id: customers.id }).from(customers);
    await assert.rejects(() => createCustomer({ displayName: "Must Roll Back", creationSource: "staff", contacts: [{ type: "email", value: "rollback@example.test", source: "staff" }] }, { ...context, actor: { ...actor, authUserId: "invalid" } }));
    assert.equal((await db.select({ id: customers.id }).from(customers)).length, before.length);
});
