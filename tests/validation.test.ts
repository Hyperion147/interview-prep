import assert from "node:assert/strict";
import test from "node:test";
import { createAgentSchema, updateAgentSchema } from "../src/lib/validation/agents";
import { parseLeadInsightText } from "../src/lib/validation/ai";
import { createLeadSchema, enquirySchema, updateLeadSchema } from "../src/lib/validation/leads";
import { createPackageSchema, packageCommandSchema, updatePackageSchema } from "../src/lib/validation/packages";
import { createTravelerGroupSchema, preferencesSchema } from "../src/lib/validation/travelers";
import { tripCommandSchema } from "../src/lib/validation/trips";
import { whatsappWebhookSchema } from "../src/lib/validation/webhooks";
import { parseJson } from "../src/lib/validation/http";

test("malformed JSON produces a stable validation response", async () => {
    const result = await parseJson(new Request("http://test", { method: "POST", body: "{" }), createLeadSchema);
    assert.equal(result.ok, false);
    if (!result.ok) {
        assert.equal(result.response.status, 400);
        assert.equal((await result.response.json()).code, "VALIDATION_ERROR");
    }
});

test("lead validation rejects missing, unexpected, invalid and excessive values", () => {
    const base = { fullName: "Alex", email: "", phone: "+442079460123", destination: "Kyoto" };
    assert.equal(createLeadSchema.safeParse(base).success, true);
    assert.equal(createLeadSchema.safeParse({ ...base, fullName: "" }).success, false);
    assert.equal(createLeadSchema.safeParse({ ...base, travelers: 101 }).success, false);
    assert.equal(createLeadSchema.safeParse({ ...base, status: "invented" }).success, false);
    assert.equal(createLeadSchema.safeParse({ ...base, extra: true }).success, false);
});

test("incomplete international enquiries remain valid without placeholder details", () => {
    assert.equal(enquirySchema.safeParse({ fullName: "李 明", email: "", phone: "+8613812345678", destination: "", source: "other" }).success, true);
});

test("money rejects negative, NaN and infinity", () => {
    const base = { name: "City break", category: "international", country: "Japan", state: "Tokyo", city: "Tokyo", description: "A short trip", durationDays: 4, durationNights: 3, price: 10 };
    for (const price of [-1, Number.NaN, Number.POSITIVE_INFINITY])
        assert.equal(createPackageSchema.safeParse({ ...base, price }).success, false);
});

test("package lifecycle is excluded from ordinary writes and commands require versions", () => {
    const base = { name: "City break", category: "international", country: "Japan", state: "Tokyo", city: "Tokyo", description: "A short trip", durationDays: 4, durationNights: 3, price: 10 };
    assert.equal(createPackageSchema.safeParse({ ...base, status: "active" }).success, false);
    assert.equal(updatePackageSchema.safeParse({ expectedVersion: 1, status: "active" }).success, false);
    assert.equal(updatePackageSchema.safeParse({ expectedVersion: 1, price: 20 }).success, true);
    assert.equal(packageCommandSchema.safeParse({ command: "retire", expectedVersion: 1 }).success, false);
    assert.equal(packageCommandSchema.safeParse({ command: "retire", expectedVersion: 1, reason: "Season ended" }).success, true);
    assert.equal(packageCommandSchema.safeParse({ command: "publish", expectedVersion: 0 }).success, false);
});

test("trip commands enforce command-specific data and UUIDs", () => {
    assert.equal(tripCommandSchema.safeParse({ id: "bad", action: "book" }).success, false);
    assert.equal(tripCommandSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000", action: "propose", itinerary: "Plan", total: -1, dueAt: "2027-01-01T00:00:00Z" }).success, false);
    assert.equal(tripCommandSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000", action: "book", total: 50 }).success, false);
    assert.equal(tripCommandSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000", action: "accept", expectedVersion: 2, proposalRevision: 3 }).success, true);
    assert.equal(tripCommandSchema.safeParse({ id: "123e4567-e89b-12d3-a456-426614174000", action: "accept", expectedVersion: 2 }).success, false);
});

test("nested traveler objects reject arbitrary properties", () => {
    assert.equal(preferencesSchema.safeParse({ dietary: ["vegan"], secret: true }).success, false);
    assert.equal(createTravelerGroupSchema.safeParse({ name: "Family", primaryName: "Sam", customerEmail: "sam@example.com", emergencyContact: { name: "Pat", unknown: true } }).success, false);
});

test("agent permissions reject unknown and duplicate grants", () => {
    const base = { fullName: "Agent", email: "agent@example.com", password: "password123" };
    assert.equal(createAgentSchema.safeParse({ ...base, permissions: ["root:all"] }).success, false);
    assert.equal(createAgentSchema.safeParse({ ...base, permissions: ["leads:read", "leads:read"] }).success, false);
});

test("update schemas preserve omitted, null, zero and false", () => {
    const lead = updateLeadSchema.parse({ expectedVersion: 3, notes: null, estimatedValue: 0 });
    assert.equal("fullName" in lead, false);
    assert.equal(lead.notes, null);
    assert.equal(lead.estimatedValue, 0);
    const agent = updateAgentSchema.parse({ expectedVersion: 1, phone: null });
    assert.equal(agent.phone, null);
});

test("AI output must be complete, bounded and structurally valid", () => {
    assert.throws(() => parseLeadInsightText("not-json"));
    assert.throws(() => parseLeadInsightText(JSON.stringify({ summary: "Only one field" })));
    assert.throws(() => parseLeadInsightText(JSON.stringify({ summary: "S", intent: "planning", sentiment: "neutral", priority: "urgent", missingDetails: [], suggestedReply: "Hi", handoffRequired: false, extractedDetails: {} })));
    assert.equal(parseLeadInsightText(JSON.stringify({ summary: "Planning Japan", intent: "planning", sentiment: "neutral", priority: "medium", missingDetails: ["dates"], suggestedReply: "What dates suit you?", handoffRequired: false, extractedDetails: { destination: "Japan", travelers: 2 } })).extractedDetails.travelers, 2);
});

test("webhook validation permits provider extensions but rejects unsupported structure", () => {
    const valid = { object: "whatsapp_business_account", extension: true, entry: [{ changes: [{ field: "messages", value: { metadata: { phone_number_id: "123" }, future_field: {} } }] }] };
    assert.equal(whatsappWebhookSchema.safeParse(valid).success, true);
    assert.equal(whatsappWebhookSchema.safeParse({ entry: "not-an-array" }).success, false);
});
