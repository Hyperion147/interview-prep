import assert from "node:assert/strict";
import test from "node:test";
import { ContactNormalizationError, normalizeEmail, normalizePhone } from "../src/lib/customer-identity/normalization";
import { classifyLegacyIdentityRecords } from "../src/lib/customer-identity/reconciliation";

test("email normalization is deterministic without provider-specific alias rewriting", () => {
    assert.equal(normalizeEmail("  Person.Name+trip@Example.COM ").normalizedValue, "person.name+trip@example.com");
    assert.throws(() => normalizeEmail("not-an-email"), ContactNormalizationError);
});

test("phone normalization accepts explicit international numbers and rejects ambiguity", () => {
    assert.equal(normalizePhone("+1 (202) 555-0123").normalizedValue, "+12025550123");
    assert.throws(() => normalizePhone("9876543210"), (error: unknown) => error instanceof ContactNormalizationError && error.reason === "ambiguous");
    assert.throws(() => normalizePhone("+000"), ContactNormalizationError);
});

test("reconciliation reports shared contacts and insufficient evidence without merging", () => {
    const report = classifyLegacyIdentityRecords([
        { source: "lead", sourceId: "1", displayName: "Parent", email: "family@example.test", phone: "+12025550123" },
        { source: "visa", sourceId: "2", displayName: "Child", email: "family@example.test" },
        { source: "lead", sourceId: "3", displayName: "Unknown", phone: "9876543210" },
    ]);
    assert.equal(report.totalSourceRecords, 3);
    assert.equal(report.sharedContactClusters, 1);
    assert.equal(report.insufficientRecords, 1);
    assert.equal(report.humanReviewRecords, 2);
    assert.equal(report.excludedFromAutomaticLinking, 3);
});

test("reconciliation identifies ambiguous authentication ownership", () => {
    const report = classifyLegacyIdentityRecords([
        { source: "user", sourceId: "1", displayName: "A", email: "a@example.test", authUserId: "same" },
        { source: "legacy", sourceId: "2", displayName: "B", email: "b@example.test", authUserId: "same" },
    ]);
    assert.equal(report.ambiguousAuthOwnership, 1);
});
