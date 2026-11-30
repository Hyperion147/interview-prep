import assert from "node:assert/strict";
import test from "node:test";
import {
    dashboardResourceAccess,
    hasAdministrativeAccess,
    hasStaffPermission,
} from "../src/lib/auth/policy";
import { PERMISSIONS, type Permission, sanitizeAgentPermissions } from "../src/lib/auth/permissions";
import { normalizeCustomerEmail, ownsCustomerEmail } from "../src/lib/auth/customer-policy";

const admin = { role: "admin", permissions: ["*"] } as const;
const leadAgent = {
    role: "agent",
    permissions: ["leads:read", "leads:write"],
} as const;

test("missing authentication configuration always denies staff access", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: false, identity: admin },
            "leads:read",
        ),
        false,
    );
    assert.equal(
        hasAdministrativeAccess({ authConfigured: false, identity: admin }),
        false,
    );
});

test("unauthenticated and customer requests have no staff access", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: null },
            "leads:read",
        ),
        false,
    );
    assert.equal(
        hasAdministrativeAccess({ authConfigured: true, identity: null }),
        false,
    );
});

test("agents receive only their explicit resource permissions", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            "leads:read",
        ),
        true,
    );
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            "visas:manage",
        ),
        false,
    );
    assert.equal(
        hasAdministrativeAccess({
            authConfigured: true,
            identity: leadAgent,
        }),
        false,
    );
});

test("active admin identities retain administrative and resource access", () => {
    assert.equal(
        hasAdministrativeAccess({ authConfigured: true, identity: admin }),
        true,
    );
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: admin },
            "packages:manage",
        ),
        true,
    );
});

test("empty permission names are denied", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: admin },
            "" as Permission,
        ),
        false,
    );
});

test("legacy lead permissions preserve existing resource access", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            PERMISSIONS.customersRead,
        ),
        true,
    );
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            PERMISSIONS.conversationsWrite,
        ),
        true,
    );
});

test("lead permissions do not grant global settings or finance commands", () => {
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            PERMISSIONS.whatsappSettingsManage,
        ),
        false,
    );
    assert.equal(
        hasStaffPermission(
            { authConfigured: true, identity: leadAgent },
            PERMISSIONS.financeRecordPayment,
        ),
        false,
    );
});

test("dashboard access excludes resources an agent cannot query", () => {
    assert.deepEqual(
        dashboardResourceAccess({ authConfigured: true, identity: leadAgent }),
        {
            leads: true,
            followUps: false,
            visas: false,
            packages: false,
            trips: true,
            finance: false,
        },
    );
});

test("agent permission input is restricted to the central registry", () => {
    assert.deepEqual(
        sanitizeAgentPermissions([
            PERMISSIONS.leadsRead,
            "agents:manage",
            "invented:permission",
            PERMISSIONS.leadsRead,
        ]),
        [PERMISSIONS.leadsRead],
    );
});

test("customer ownership uses normalized verified email", () => {
    const identity = {
        authUserId: "customer-a",
        verifiedEmail: normalizeCustomerEmail(" A@Example.com "),
    };
    assert.equal(ownsCustomerEmail(identity, "a@example.com"), true);
    assert.equal(ownsCustomerEmail(identity, "b@example.com"), false);
});
