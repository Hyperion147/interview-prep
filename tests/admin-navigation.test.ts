import assert from "node:assert/strict";
import test from "node:test";
import {
    ADMIN_ACCOUNT_ACTIONS,
    filterAdminNavigation,
    getAdminRouteLabel,
    isAdminRouteActive,
} from "../src/lib/crm/admin-navigation";
import { PERMISSIONS } from "../src/lib/auth/permissions";

test("navigation removes unauthorized destinations and empty groups", () => {
    const groups = filterAdminNavigation({
        role: "agent",
        permissions: [PERMISSIONS.leadsRead],
    });
    assert.deepEqual(groups.map((group) => group.label), ["Workspace", "Sales", "Operations"]);
    assert.deepEqual(
        groups.flatMap((group) => group.items.map((item) => item.label)),
        ["Overview", "Inbox", "Leads", "Trips", "Travel parties"],
    );
});

test("admin navigation exposes every supported route with explicit labels", () => {
    const groups = filterAdminNavigation({ role: "admin", permissions: [] });
    assert.deepEqual(
        groups.flatMap((group) => group.items.map((item) => [item.href, item.label])),
        [
            ["/admin", "Overview"],
            ["/admin/inbox", "Inbox"],
            ["/admin/leads", "Leads"],
            ["/admin/follow-up", "Follow-ups"],
            ["/admin/trips", "Trips"],
            ["/admin/clients", "Travel parties"],
            ["/admin/visas", "Visas"],
            ["/admin/packages", "Packages"],
            ["/admin/agents", "Agents"],
        ],
    );
});

test("nested routes activate their parent without activating overview", () => {
    assert.equal(isAdminRouteActive("/admin/visas/abc", "/admin/visas"), true);
    assert.equal(isAdminRouteActive("/admin/visas/abc", "/admin"), false);
    assert.equal(isAdminRouteActive("/admin/packages", "/admin/visas"), false);
    assert.equal(getAdminRouteLabel("/admin/visas/abc"), "Visas");
});

test("unknown admin routes receive a safe workspace label", () => {
    assert.equal(getAdminRouteLabel("/admin/unknown"), "Workspace");
});

test("account actions expose only supported website and sign-out controls", () => {
    assert.deepEqual(ADMIN_ACCOUNT_ACTIONS, {
        customerSite: { label: "Customer website", href: "/" },
        signOut: { label: "Sign out" },
    });
});
