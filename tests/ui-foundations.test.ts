import assert from "node:assert/strict";
import test from "node:test";
import { validateCommandValue } from "../src/components/shared/command-dialog";
import { getStatusPresentation } from "../src/components/shared/status-badge";
import { badgeVariants } from "../src/components/ui/badge";

test("status mappings use explicit semantic labels and tones", () => {
    assert.deepEqual(getStatusPresentation("publication", "active"), {
        label: "Published",
        tone: "success",
    });
    assert.deepEqual(getStatusPresentation("visa", "ready_for_submission"), {
        label: "Ready for submission",
        tone: "information",
    });
    assert.deepEqual(getStatusPresentation("trip", "paid"), {
        label: "Legacy paid flag",
        tone: "warning",
    });
});

test("unknown states fail safely without a success tone", () => {
    assert.deepEqual(getStatusPresentation("publication", "provider_pending"), {
        label: "Provider pending",
        tone: "neutral",
    });
    assert.deepEqual(getStatusPresentation("message", ""), {
        label: "Unknown",
        tone: "neutral",
    });
});

test("semantic badge variants resolve to shared theme tokens", () => {
    assert.match(badgeVariants({ variant: "success" }), /bg-success/);
    assert.match(badgeVariants({ variant: "warning" }), /bg-warning/);
    assert.match(badgeVariants({ variant: "critical" }), /bg-critical/);
    assert.match(badgeVariants({ variant: "ai" }), /bg-ai/);
});

test("command inputs enforce required and minimum-length rules", () => {
    const input = { label: "Reason", required: true, minimumLength: 3 };
    assert.equal(validateCommandValue(input, ""), "Reason is required.");
    assert.equal(
        validateCommandValue(input, "no"),
        "Reason must be at least 3 characters.",
    );
    assert.equal(validateCommandValue(input, "Valid reason"), null);
    assert.equal(validateCommandValue(undefined, ""), null);
});
