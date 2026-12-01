import assert from "node:assert/strict";
import { before, test } from "node:test";
import { and, eq } from "drizzle-orm";
import { db } from "../../src/db";
import { admins, agents } from "../../src/db/schema/auth";
import { domainAuditEvents } from "../../src/db/schema/audit";
import { followUps } from "../../src/db/schema/follow-ups";
import { leads } from "../../src/db/schema/leads";
import { travelPackages } from "../../src/db/schema/packages";
import { travelerDocuments, travelerGroups, travelers } from "../../src/db/schema/travelers";
import { tripWorkflow } from "../../src/db/schema/trip-workflow";
import { visaApplications } from "../../src/db/schema/visas";
import { crmAutomationSettings, leadActivities, leadAiInsightHistory, leadAutomation, whatsappMessages } from "../../src/db/schema/whatsapp";
import { runWithSyntheticAuth, type SyntheticAuthSession } from "../../src/lib/auth/test-auth-context";
import type { StaffIdentity } from "../../src/lib/auth/authorization";
import { acceptTripProposal, createTripProposal } from "../../src/lib/domain/trips";
import { executeLeadCommand } from "../../src/lib/domain/leads";
import { POST as tripPost } from "../../src/app/api/trips/route";
import { GET as followUpGet, POST as followUpPost } from "../../src/app/api/follow-ups/route";
import { PATCH as followUpPatch } from "../../src/app/api/follow-ups/[id]/route";
import { GET as travelerGet } from "../../src/app/api/travelers/[id]/route";
import { PATCH as travelerPatch } from "../../src/app/api/travelers/[id]/members/[memberId]/route";
import { PATCH as settingsPatch } from "../../src/app/api/whatsapp/settings/route";
import { POST as agentCommandPost } from "../../src/app/api/agents/[id]/commands/route";
import { PATCH as automationPatch } from "../../src/app/api/leads/[id]/automation/route";
import { GET as inboxDetailGet } from "../../src/app/api/inbox/[id]/route";
import { POST as visaCommandPost } from "../../src/app/api/visas/[id]/commands/route";
import { PATCH as documentPatch } from "../../src/app/api/travelers/documents/[documentId]/route";
import { GET as agentListGet } from "../../src/app/api/agents/route";
import { POST as whatsappPost } from "../../src/app/api/leads/[id]/whatsapp/route";
import { GET as leadsGet, POST as leadPost } from "../../src/app/api/leads/route";
import { PATCH as leadPatch } from "../../src/app/api/leads/[id]/route";
import { POST as packagePost } from "../../src/app/api/packages/route";
import { PATCH as packagePatch, DELETE as packageDelete } from "../../src/app/api/packages/[id]/route";
import { POST as packageCommandPost } from "../../src/app/api/packages/[id]/commands/route";
import { GET as publicPackagesGet } from "../../src/app/api/public/packages/route";
import { POST as conversationNotePost } from "../../src/app/api/inbox/[id]/notes/route";
import { POST as customerPost } from "../../src/app/api/customers/route";
import { POST as customerIdentityLinkPost, DELETE as customerIdentityLinkDelete } from "../../src/app/api/customers/[id]/identity-links/route";
import { customerAuthIdentities, customers } from "../../src/db/schema/customers";
import { getStableCustomerIdentity } from "../../src/lib/auth/customer-ownership";

const ids = {
    admin: "10000000-0000-4000-8000-000000000001",
    sales: "10000000-0000-4000-8000-000000000002",
    operations: "10000000-0000-4000-8000-000000000003",
    visa: "10000000-0000-4000-8000-000000000004",
    communication: "10000000-0000-4000-8000-000000000005",
    restricted: "10000000-0000-4000-8000-000000000006",
    suspended: "10000000-0000-4000-8000-000000000007",
    customerA: "20000000-0000-4000-8000-000000000001",
    customerB: "20000000-0000-4000-8000-000000000002",
    unconfirmed: "20000000-0000-4000-8000-000000000003",
} as const;

const sessions = {
    admin: { authUserId: ids.admin },
    sales: { authUserId: ids.sales },
    operations: { authUserId: ids.operations },
    visa: { authUserId: ids.visa },
    communication: { authUserId: ids.communication },
    restricted: { authUserId: ids.restricted },
    suspended: { authUserId: ids.suspended },
    customerA: { authUserId: ids.customerA, email: "customer-a@example.test", emailConfirmed: true },
    customerB: { authUserId: ids.customerB, email: "customer-b@example.test", emailConfirmed: true },
    unconfirmed: { authUserId: ids.unconfirmed, email: "customer-a@example.test", emailConfirmed: false },
} satisfies Record<string, SyntheticAuthSession>;

let adminIdentity: StaffIdentity;
let suspendedAgentId: string;

before(async () => {
    const [admin] = await db.insert(admins).values({ authUserId: ids.admin, email: "admin@example.test", fullName: "Route Admin" }).returning();
    adminIdentity = { authUserId: ids.admin, role: "admin", recordId: admin.id, permissions: ["*"] };
    const staff = await db.insert(agents).values([
        { authUserId: ids.sales, email: "sales@example.test", fullName: "Sales Agent", status: "active", permissions: ["leads:read", "leads:write", "follow-ups:manage"] },
        { authUserId: ids.operations, email: "operations@example.test", fullName: "Operations Agent", status: "active", permissions: ["trips:read", "trips:write", "follow-ups:manage", "customers:read"] },
        { authUserId: ids.visa, email: "visa@example.test", fullName: "Visa Specialist", status: "active", permissions: ["visas:manage", "documents:read", "documents:write", "customers:read"] },
        { authUserId: ids.communication, email: "communication@example.test", fullName: "Communication Agent", status: "active", permissions: ["conversations:read", "conversations:write"] },
        { authUserId: ids.restricted, email: "restricted@example.test", fullName: "Restricted Agent", status: "active", permissions: ["leads:read"] },
        { authUserId: ids.suspended, email: "suspended@example.test", fullName: "Suspended Agent", status: "suspended", permissions: ["trips:write", "follow-ups:manage", "whatsapp-settings:manage"] },
    ]).returning();
    suspendedAgentId = staff.at(-1)!.id;
});

function request(body: unknown, method = "POST") {
    return new Request("http://localhost/test", {
        method,
        headers: { "content-type": "application/json", "x-request-id": "route-security-test" },
        body: JSON.stringify(body),
    });
}

function asSession<T>(session: SyntheticAuthSession | null, operation: () => T) {
    return runWithSyntheticAuth(session, operation);
}

async function makeLead(email = `lead-${crypto.randomUUID()}@example.test`, status: typeof leads.$inferInsert.status = "qualified") {
    const [lead] = await db.insert(leads).values({
        fullName: "Route Test Lead", email, phone: "+919999999999", destination: "Japan", status,
    }).returning();
    return lead;
}

async function proposalFor(email: string) {
    const lead = await makeLead(email);
    const result = await createTripProposal(lead.id, lead.version, {
        itinerary: "Synthetic itinerary", total: 100000, dueAt: "2035-01-01T00:00:00Z",
    }, { actor: adminIdentity, correlationId: "route-fixture" });
    return result;
}

async function aggregateSnapshot(leadId: string) {
    const [[lead], [trip], tasks, audits] = await Promise.all([
        db.select().from(leads).where(eq(leads.id, leadId)),
        db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, leadId)),
        db.select().from(followUps).where(eq(followUps.leadId, leadId)),
        db.select().from(domainAuditEvents).where(eq(domainAuditEvents.entityId, leadId)),
    ]);
    return { lead, trip: trip ?? null, tasks, audits };
}

test("trip proposal route enforces staff permission and suspended-state denial before side effects", async () => {
    for (const [name, session] of [["unauthenticated", null], ["customer", sessions.customerA], ["restricted", sessions.restricted], ["suspended", sessions.suspended]] as const) {
        const lead = await makeLead();
        const beforeState = await aggregateSnapshot(lead.id);
        const response = await asSession(session, () => tripPost(request({ id: lead.id, action: "propose", expectedLeadVersion: lead.version, itinerary: "Denied", total: 50000, dueAt: "2035-02-01T00:00:00Z" })));
        assert.equal(response.status, 403, name);
        assert.deepEqual(await aggregateSnapshot(lead.id), beforeState, `${name} changed proposal state`);
    }
    const lead = await makeLead();
    const response = await asSession(sessions.operations, () => tripPost(request({ id: lead.id, action: "propose", expectedLeadVersion: lead.version, itinerary: "Authorized", total: 50000, dueAt: "2035-02-01T00:00:00Z" })));
    assert.equal(response.status, 200);
    assert.equal((await aggregateSnapshot(lead.id)).trip?.proposalRevision, 1);
});

test("customer acceptance route derives ownership from verified identity and blocks IDOR", async () => {
    const a = await proposalFor(sessions.customerA.email);
    const b = await proposalFor(sessions.customerB.email);
    const bBefore = await aggregateSnapshot(b.lead.id);
    const cross = await asSession(sessions.customerA, () => tripPost(request({ id: b.lead.id, action: "accept", expectedVersion: b.trip.version, proposalRevision: 1 })));
    assert.equal(cross.status, 404);
    assert.deepEqual(await aggregateSnapshot(b.lead.id), bBefore);
    const unauthenticated = await asSession(null, () => tripPost(request({ id: a.lead.id, action: "accept", expectedVersion: a.trip.version, proposalRevision: 1 })));
    assert.equal(unauthenticated.status, 401);
    const unconfirmed = await asSession(sessions.unconfirmed, () => tripPost(request({ id: a.lead.id, action: "accept", expectedVersion: a.trip.version, proposalRevision: 1 })));
    assert.equal(unconfirmed.status, 401);
    const forged = await asSession(sessions.customerA, () => tripPost(request({ id: a.lead.id, action: "accept", expectedVersion: a.trip.version, proposalRevision: 1, email: sessions.customerB.email })));
    assert.equal(forged.status, 400);
    const own = await asSession(sessions.customerA, () => tripPost(request({ id: a.lead.id, action: "accept", expectedVersion: a.trip.version, proposalRevision: 1 })));
    assert.equal(own.status, 200);
    const [accepted] = await db.select().from(tripWorkflow).where(eq(tripWorkflow.leadId, a.lead.id));
    assert.equal(accepted.acceptedByAuthUserId, ids.customerA);
    assert.equal(accepted.acceptedRevision, 1);
    const duplicate = await asSession(sessions.customerA, () => tripPost(request({ id: a.lead.id, action: "accept", expectedVersion: a.trip.version, proposalRevision: 1 })));
    assert.equal(duplicate.status, 409);
});

test("stale or closed proposal acceptance fails without downstream mutations", async () => {
    const stale = await proposalFor(sessions.customerA.email);
    const staleResponse = await asSession(sessions.customerA, () => tripPost(request({ id: stale.lead.id, action: "accept", expectedVersion: stale.trip.version + 1, proposalRevision: 1 })));
    assert.equal(staleResponse.status, 409);
    assert.equal((await aggregateSnapshot(stale.lead.id)).trip?.stage, "proposed");

    const closed = await proposalFor(sessions.customerA.email);
    const [fresh] = await db.select().from(leads).where(eq(leads.id, closed.lead.id));
    await executeLeadCommand(closed.lead.id, { command: "close_lost", expectedVersion: fresh.version, reason: "Route closure fixture" }, { actor: adminIdentity });
    const beforeState = await aggregateSnapshot(closed.lead.id);
    const response = await asSession(sessions.customerA, () => tripPost(request({ id: closed.lead.id, action: "accept", expectedVersion: closed.trip.version, proposalRevision: 1 })));
    assert.equal(response.status, 409);
    assert.deepEqual(await aggregateSnapshot(closed.lead.id), beforeState);
});

test("booking route is staff-only and successful confirmation preserves atomic consequences", async () => {
    const fixture = await proposalFor(sessions.customerA.email);
    const accepted = await acceptTripProposal(fixture.lead.id, fixture.trip.version, 1, { actor: { authUserId: ids.customerA, verifiedEmail: sessions.customerA.email } });
    for (const session of [sessions.customerA, sessions.restricted, sessions.suspended]) {
        const beforeState = await aggregateSnapshot(fixture.lead.id);
        const denied = await asSession(session, () => tripPost(request({ id: fixture.lead.id, action: "book", expectedVersion: accepted.version })));
        assert.equal(denied.status, 403);
        assert.deepEqual(await aggregateSnapshot(fixture.lead.id), beforeState);
    }
    const bookedResponse = await asSession(sessions.operations, () => tripPost(request({ id: fixture.lead.id, action: "book", expectedVersion: accepted.version })));
    assert.equal(bookedResponse.status, 200);
    const state = await aggregateSnapshot(fixture.lead.id);
    assert.equal(state.lead.status, "won"); assert.equal(state.trip?.stage, "booked");
    assert.equal(state.tasks.filter((task) => task.category === "operations").length, 3);
    assert.equal(state.tasks.filter((task) => task.category === "sales" && ["scheduled", "missed"].includes(task.status)).length, 0);
    assert.ok(state.audits.some((event) => event.command === "booking_confirmed"));
});

test("classified task routes reject forged categories, closed sales work, and unsupported relationships", async () => {
    const lead = await makeLead();
    const forged = await asSession(sessions.sales, () => followUpPost(request({ leadId: lead.id, title: "Forged", scheduledAt: "2035-01-01T00:00:00Z", category: "system", generationKey: "forged" })));
    assert.equal(forged.status, 400);
    const premature = await asSession(sessions.operations, () => followUpPost(request({ leadId: lead.id, title: "Premature ops", scheduledAt: "2035-01-01T00:00:00Z", category: "operations" })));
    assert.equal(premature.status, 422);
    const customer = await asSession(sessions.customerA, () => followUpPost(request({ leadId: lead.id, title: "Internal task", scheduledAt: "2035-01-01T00:00:00Z", category: "sales" })));
    assert.equal(customer.status, 403);
    const [created] = await db.insert(followUps).values({ leadId: lead.id, title: "Route task", scheduledAt: new Date("2035-01-01T00:00:00Z"), category: "sales" }).returning();
    const bypass = await asSession(sessions.sales, () => followUpPatch(request({ expectedVersion: created.version, category: "operations" }, "PATCH"), { params: Promise.resolve({ id: created.id }) }));
    assert.equal(bypass.status, 400);
    const [unchanged] = await db.select().from(followUps).where(eq(followUps.id, created.id));
    assert.equal(unchanged.category, "sales"); assert.equal(unchanged.generationKey, null);
});

test("traveler routes minimize sensitive projections and enforce parent-child identifiers", async () => {
    const [groupA] = await db.insert(travelerGroups).values({ name: "Customer A party", customerEmail: sessions.customerA.email }).returning();
    const [groupB] = await db.insert(travelerGroups).values({ name: "Customer B party", customerEmail: sessions.customerB.email }).returning();
    const [member] = await db.insert(travelers).values({ groupId: groupA.id, fullName: "Sensitive Traveler", passportLast4: "1234", passportCountry: "IN" }).returning();
    await db.insert(travelerDocuments).values({ travelerId: member.id, type: "passport", label: "Passport" });
    await db.insert(visaApplications).values({ applicantName: "Sensitive Traveler", email: sessions.customerA.email, phone: "+919999999998", passportNumber: "FULL-PASSPORT", destinationCountry: "Japan", visaType: "Tourist" });

    const restricted = await asSession(sessions.operations, () => travelerGet(new Request("http://localhost/api/travelers/test"), { params: Promise.resolve({ id: groupA.id }) }));
    assert.equal(restricted.status, 200);
    const payload = await restricted.json();
    assert.equal("passportLast4" in payload.members[0], false);
    assert.deepEqual(payload.documents, []); assert.deepEqual(payload.visas, []);
    const customer = await asSession(sessions.customerA, () => travelerGet(new Request("http://localhost/api/travelers/test"), { params: Promise.resolve({ id: groupA.id }) }));
    assert.equal(customer.status, 403);
    const crossParent = await asSession(sessions.sales, () => travelerPatch(request({ expectedVersion: member.version, fullName: "IDOR attempt" }, "PATCH"), { params: Promise.resolve({ id: groupB.id, memberId: member.id }) }));
    assert.equal(crossParent.status, 404);
    assert.equal((await db.select().from(travelers).where(eq(travelers.id, member.id)))[0].fullName, "Sensitive Traveler");
});

test("global settings, agent lifecycle, AI management, and payment remain fail-closed", async () => {
    const settingsBefore = await db.select().from(crmAutomationSettings);
    for (const session of [sessions.sales, sessions.restricted, sessions.suspended, sessions.customerA]) {
        const response = await asSession(session, () => settingsPatch(request({ enabled: true }, "PATCH")));
        assert.equal(response.status, 403);
    }
    assert.deepEqual(await db.select().from(crmAutomationSettings), settingsBefore);
    const [policy] = await db.insert(crmAutomationSettings).values({ id: "default" }).onConflictDoUpdate({
        target: crmAutomationSettings.id,
        set: { whatsappAutoReplyEnabled: false },
    }).returning();
    const enabled = await asSession(sessions.admin, () => settingsPatch(request({
        enabled: true,
        expectedVersion: policy.version,
        reason: "Approved route test",
    }, "PATCH")));
    assert.equal(enabled.status, 200);
    const changedPolicy = await enabled.json();
    assert.equal(changedPolicy.whatsappAutoReplyEnabled, true);
    const stalePolicy = await asSession(sessions.admin, () => settingsPatch(request({
        enabled: false,
        expectedVersion: policy.version,
        reason: "Stale route test",
    }, "PATCH")));
    assert.equal(stalePolicy.status, 409);
    const selfReactivate = await asSession(sessions.suspended, () => agentCommandPost(request({ command: "reactivate", expectedVersion: 1, reason: "Self service" }), { params: Promise.resolve({ id: suspendedAgentId }) }));
    assert.equal(selfReactivate.status, 403);
    const targetLead = await makeLead();
    const aiDenied = await asSession(sessions.restricted, () => automationPatch(request({ autoReplyEnabled: true, expectedVersion: 1, reason: "Unauthorized" }, "PATCH"), { params: Promise.resolve({ id: targetLead.id }) }));
    assert.equal(aiDenied.status, 403);
    const payment = await asSession(sessions.admin, () => tripPost(request({ id: targetLead.id, action: "pay" })));
    assert.equal(payment.status, 409);
    assert.equal((await db.select().from(leads).where(eq(leads.id, targetLead.id)))[0].status, "qualified");
});

test("route authorization matrix exposes only permitted task data", async () => {
    const denied = await asSession(sessions.restricted, () => followUpGet());
    assert.equal(denied.status, 403);
    const allowed = await asSession(sessions.sales, () => followUpGet());
    assert.equal(allowed.status, 200);
    const rows = await allowed.json() as Array<Record<string, unknown>>;
    assert.ok(Array.isArray(rows));
    assert.ok(rows.every((row) => !("generationKey" in row)));
    const suspended = await asSession(sessions.suspended, () => followUpGet());
    assert.equal(suspended.status, 403);
});

test("conversation detail returns a minimal lead projection and messaging remains staff-only", async () => {
    const [lead] = await db.insert(leads).values({
        fullName: "Conversation Customer", email: "conversation@example.test", phone: "+919999999991",
        destination: "Japan", notes: "Internal commercial note", estimatedValue: "999999", status: "contacted",
    }).returning();
    await db.insert(leadAutomation).values({ leadId: lead.id });
    await db.insert(whatsappMessages).values({
        id: `route-message-${crypto.randomUUID()}`,
        leadId: lead.id,
        direction: "inbound",
        status: "received",
        body: "Customer message",
        sentByAuthUserId: ids.admin,
    });
    await db.insert(leadAiInsightHistory).values({
        leadId: lead.id,
        summary: "Safe summary",
        intent: "travel",
        sentiment: "positive",
        priority: "medium",
        suggestedReply: "Safe reply",
        leadScore: 50,
        model: "test-model",
        promptVersion: "test-v1",
    });
    await db.insert(leadActivities).values({
        leadId: lead.id,
        kind: "note",
        body: "Visible activity",
        metadata: { internalCorrelation: "must-not-leak" },
    });
    await db.insert(followUps).values({
        leadId: lead.id,
        title: "Visible task",
        scheduledAt: new Date("2035-01-01T00:00:00Z"),
        notes: "Internal task note",
        outcome: "Internal task outcome",
        generationKey: `route-task-${crypto.randomUUID()}`,
    });
    const response = await asSession(sessions.communication, () => inboxDetailGet(new Request("http://localhost/api/inbox/test"), { params: Promise.resolve({ id: lead.id }) }));
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.lead.fullName, "Conversation Customer");
    assert.equal("notes" in payload.lead, false);
    assert.equal("estimatedValue" in payload.lead, false);
    assert.equal("email" in payload.lead, false);
    assert.equal("sentByAuthUserId" in payload.messages[0], false);
    assert.equal("providerTimestamp" in payload.messages[0], false);
    assert.equal("intent" in payload.history[0], false);
    assert.equal("extractedDetails" in payload.history[0], false);
    assert.equal("metadata" in payload.activities[0], false);
    assert.equal("notes" in payload.tasks[0], false);
    assert.equal("outcome" in payload.tasks[0], false);
    assert.equal("generationKey" in payload.tasks[0], false);
    assert.deepEqual(Object.keys(payload.automation).sort(), ["assignedAgentId", "leadScore", "summary", "version"]);
    const legacyReader = await asSession(sessions.restricted, () => inboxDetailGet(new Request("http://localhost/api/inbox/test"), { params: Promise.resolve({ id: lead.id }) }));
    assert.equal(legacyReader.status, 200);
    const legacyPayload = await legacyReader.json();
    assert.equal("notes" in legacyPayload.lead, false);
    assert.equal("estimatedValue" in legacyPayload.lead, false);
    const denied = await asSession(sessions.customerA, () => inboxDetailGet(new Request("http://localhost/api/inbox/test"), { params: Promise.resolve({ id: lead.id }) }));
    assert.equal(denied.status, 403);
    const beforeMessages = await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id));
    for (const session of [sessions.customerA, sessions.restricted, sessions.suspended]) {
        const send = await asSession(session, () => whatsappPost(request({ message: "Unauthorized provider call" }), { params: Promise.resolve({ id: lead.id }) }));
        assert.equal(send.status, 403);
    }
    assert.deepEqual(await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id)), beforeMessages);
});

test("visa and document commands require specialist permissions and retain lifecycle rules", async () => {
    const [visa] = await db.insert(visaApplications).values({
        applicantName: "Visa Route Customer", email: "visa-route@example.test", phone: "+919999999992",
        passportNumber: "PRIVATE-PASSPORT", destinationCountry: "Japan", visaType: "Tourist",
    }).returning();
    const deniedVisa = await asSession(sessions.restricted, () => visaCommandPost(request({ command: "request_documents", expectedVersion: visa.version }), { params: Promise.resolve({ id: visa.id }) }));
    assert.equal(deniedVisa.status, 403);
    const allowedVisa = await asSession(sessions.visa, () => visaCommandPost(request({ command: "request_documents", expectedVersion: visa.version }), { params: Promise.resolve({ id: visa.id }) }));
    assert.equal(allowedVisa.status, 200);

    const [group] = await db.insert(travelerGroups).values({ name: "Document Route Party", customerEmail: "docs@example.test" }).returning();
    const [traveler] = await db.insert(travelers).values({ groupId: group.id, fullName: "Document Traveler" }).returning();
    const [document] = await db.insert(travelerDocuments).values({ travelerId: traveler.id, type: "passport", label: "Passport" }).returning();
    const deniedDocument = await asSession(sessions.operations, () => documentPatch(request({ command: "record_received", expectedVersion: document.version }, "PATCH"), { params: Promise.resolve({ documentId: document.id }) }));
    assert.equal(deniedDocument.status, 403);
    const received = await asSession(sessions.visa, () => documentPatch(request({ command: "record_received", expectedVersion: document.version }, "PATCH"), { params: Promise.resolve({ documentId: document.id }) }));
    assert.equal(received.status, 200);
    assert.equal((await received.json()).status, "uploaded");
});

test("agent permission data is admin-only and suspended identities cannot reuse prior grants", async () => {
    for (const session of [sessions.sales, sessions.operations, sessions.restricted, sessions.suspended, sessions.customerA]) {
        const denied = await asSession(session, () => agentListGet());
        assert.equal(denied.status, 403);
    }
    const allowed = await asSession(sessions.admin, () => agentListGet());
    assert.equal(allowed.status, 200);
    const rows = await allowed.json() as Array<{
        authUserId: string | null;
        status: string;
        permissions: string[];
    }>;
    assert.ok(rows.some((row) => row.authUserId === ids.suspended && row.status === "suspended"));
    assert.ok(rows.every((row) => Array.isArray(row.permissions)));
});

test("synthetic authentication cannot be enabled by HTTP input or outside the test environment", async () => {
    const forgedRequest = new Request("http://localhost/api/whatsapp/settings", {
        method: "PATCH",
        headers: {
            "content-type": "application/json",
            "x-auth-user-id": ids.admin,
            "x-test-auth-user": ids.admin,
        },
        body: JSON.stringify({ whatsappAutoReplyEnabled: true }),
    });
    const denied = await asSession(null, () => settingsPatch(forgedRequest));
    assert.equal(denied.status, 403);

    const priorNodeEnv = process.env.NODE_ENV;
    Reflect.set(process.env, "NODE_ENV", "production");
    try {
        assert.throws(
            () => runWithSyntheticAuth(sessions.admin, () => undefined),
            /only to the test runner/,
        );
    } finally {
        if (priorNodeEnv === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
        else Reflect.set(process.env, "NODE_ENV", priorNodeEnv);
    }
});

test("package routes enforce draft-first lifecycle, authorization, retirement visibility, and stale versions", async () => {
    const input = {
        name: "Route Package",
        category: "international",
        country: "Japan",
        state: "Tokyo",
        city: "Tokyo",
        description: "A package route security fixture.",
        region: "East Asia",
        imageUrl: "https://example.test/package.jpg",
        hotel: "Route Hotel",
        rating: 4.6,
        features: ["Breakfast"],
        durationDays: 5,
        durationNights: 4,
        price: 100000,
    };
    const deniedCreate = await asSession(sessions.sales, () => packagePost(request(input)));
    assert.equal(deniedCreate.status, 403);
    const createdResponse = await asSession(sessions.admin, () => packagePost(request(input)));
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.equal(created.status, "draft");

    const forgedLifecycle = await asSession(sessions.admin, () => packagePatch(
        request({ expectedVersion: created.version, status: "active" }, "PATCH"),
        { params: Promise.resolve({ id: created.id }) },
    ));
    assert.equal(forgedLifecycle.status, 400);
    const publishedResponse = await asSession(sessions.admin, () => packageCommandPost(
        request({ command: "publish", expectedVersion: created.version }),
        { params: Promise.resolve({ id: created.id }) },
    ));
    assert.equal(publishedResponse.status, 200);
    const published = await publishedResponse.json();
    const publicAfterPublish = await publicPackagesGet();
    assert.ok((await publicAfterPublish.json()).some((item: { id: string }) => item.id === created.id));

    const stale = await asSession(sessions.admin, () => packagePatch(
        request({ expectedVersion: created.version, hotel: "Stale hotel" }, "PATCH"),
        { params: Promise.resolve({ id: created.id }) },
    ));
    assert.equal(stale.status, 409);
    const retiredResponse = await asSession(sessions.admin, () => packageCommandPost(
        request({ command: "retire", expectedVersion: published.version, reason: "Route retirement test" }),
        { params: Promise.resolve({ id: created.id }) },
    ));
    assert.equal(retiredResponse.status, 200);
    const publicAfterRetire = await publicPackagesGet();
    assert.equal((await publicAfterRetire.json()).some((item: { id: string }) => item.id === created.id), false);
    const deletion = await asSession(sessions.admin, () => packageDelete(
        new Request("http://localhost/api/packages/test", { method: "DELETE" }),
        { params: Promise.resolve({ id: created.id }) },
    ));
    assert.equal(deletion.status, 409);
    assert.equal((await db.select().from(travelPackages).where(eq(travelPackages.id, created.id))).length, 1);
    const audits = await db.select().from(domainAuditEvents).where(eq(domainAuditEvents.entityId, created.id));
    assert.ok(audits.some((event) => event.command === "retire"));
});

test("conversation-note route records the staff actor without creating customer messages", async () => {
    const lead = await makeLead();
    await db.insert(leadAutomation).values({ leadId: lead.id });
    const denied = await asSession(sessions.restricted, () => conversationNotePost(
        request({ note: "Unauthorized note" }),
        { params: Promise.resolve({ id: lead.id }) },
    ));
    assert.equal(denied.status, 403);
    const beforeMessages = await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id));
    const createdResponse = await asSession(sessions.communication, () => conversationNotePost(
        request({ note: "Internal route note" }),
        { params: Promise.resolve({ id: lead.id }) },
    ));
    assert.equal(createdResponse.status, 201);
    const created = await createdResponse.json();
    assert.equal(created.createdByAuthUserId, ids.communication);
    assert.deepEqual(await db.select().from(whatsappMessages).where(eq(whatsappMessages.leadId, lead.id)), beforeMessages);
    const [audit] = await db.select().from(domainAuditEvents).where(and(
        eq(domainAuditEvents.entityType, "conversation_note"),
        eq(domainAuditEvents.entityId, created.id),
    ));
    assert.equal(audit.actorAuthUserId, ids.communication);
    assert.equal(JSON.stringify(audit).includes("Internal route note"), false);
});

test("lead financial estimates require financial visibility and remain estimates", async () => {
    const lead = await makeLead();
    await db.update(leads).set({ estimatedValue: "75000" }).where(eq(leads.id, lead.id));
    const restrictedList = await asSession(sessions.restricted, () => leadsGet());
    assert.equal(restrictedList.status, 200);
    const restrictedRows = await restrictedList.json();
    assert.equal(restrictedRows.find((row: { id: string }) => row.id === lead.id).estimatedValue, null);

    const forbiddenCreate = await asSession(sessions.sales, () => leadPost(request({
        fullName: "Financial bypass",
        email: "financial-bypass@example.test",
        phone: "+919999999990",
        destination: "Japan",
        estimatedValue: 100000,
    })));
    assert.equal(forbiddenCreate.status, 403);
    const forbiddenEdit = await asSession(sessions.sales, () => leadPatch(
        request({ expectedVersion: lead.version, estimatedValue: 100000 }, "PATCH"),
        { params: Promise.resolve({ id: lead.id }) },
    ));
    assert.equal(forbiddenEdit.status, 403);
    assert.equal((await db.select().from(leads).where(eq(leads.id, lead.id)))[0].estimatedValue, "75000.00");

    const adminList = await asSession(sessions.admin, () => leadsGet());
    const adminRows = await adminList.json();
    assert.equal(adminRows.find((row: { id: string }) => row.id === lead.id).estimatedValue, "75000.00");
});

test("stable customer ownership requires an explicit auth link and admin controls linking", async () => {
    const deniedCreate = await asSession(sessions.restricted, () => customerPost(request({ displayName: "Denied" })));
    assert.equal(deniedCreate.status, 403);
    const createdResponse = await asSession(sessions.sales, () => customerPost(request({ displayName: "Route Customer", contacts: [{ type: "email", value: sessions.customerA.email, source: "staff", primary: true }] })));
    assert.equal(createdResponse.status, 201);
    const customer = await createdResponse.json();

    const matchingEmailOnly = await asSession(sessions.customerA, () => getStableCustomerIdentity());
    assert.equal(matchingEmailOnly, null);
    const deniedLink = await asSession(sessions.sales, () => customerIdentityLinkPost(
        request({ authUserId: ids.customerA, reason: "Attempted by sales agent" }),
        { params: Promise.resolve({ id: customer.id }) },
    ));
    assert.equal(deniedLink.status, 403);
    const linkedResponse = await asSession(sessions.admin, () => customerIdentityLinkPost(
        request({ authUserId: ids.customerA, reason: "Identity evidence reviewed" }),
        { params: Promise.resolve({ id: customer.id }) },
    ));
    assert.equal(linkedResponse.status, 201);
    const linked = await linkedResponse.json();
    const stable = await asSession({ ...sessions.customerA, email: "changed@example.test" }, () => getStableCustomerIdentity());
    assert.equal(stable?.customerId, customer.id);

    const other = await db.insert(customers).values({ displayName: "Other Customer", creationSource: "staff" }).returning();
    const conflict = await asSession(sessions.admin, () => customerIdentityLinkPost(
        request({ authUserId: ids.customerA, reason: "Conflicting ownership attempt" }),
        { params: Promise.resolve({ id: other[0].id }) },
    ));
    assert.equal(conflict.status, 409);
    assert.equal((await db.select().from(customerAuthIdentities).where(eq(customerAuthIdentities.providerSubject, ids.customerA))).length, 1);
    const revokeRequest = new Request(`http://localhost/api/customers/${customer.id}/identity-links?linkId=${linked.id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ reason: "Customer access revoked by administrator" }) });
    const revoked = await asSession(sessions.admin, () => customerIdentityLinkDelete(revokeRequest, { params: Promise.resolve({ id: customer.id }) }));
    assert.equal(revoked.status, 200);
    assert.equal(await asSession(sessions.customerA, () => getStableCustomerIdentity()), null);
    const audits = await db.select().from(domainAuditEvents).where(and(eq(domainAuditEvents.entityId, customer.id), eq(domainAuditEvents.command, "unlink_auth_identity")));
    assert.equal(audits.length, 1);
});
