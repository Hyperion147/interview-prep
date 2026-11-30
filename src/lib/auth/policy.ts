import {
    LEGACY_PERMISSION_GRANTS,
    type Permission,
} from "./permissions";

export type AuthorizationIdentity = {
    role: "admin" | "agent";
    permissions: readonly string[];
};

export type StaffAccessContext = {
    authConfigured: boolean;
    identity: AuthorizationIdentity | null;
};

/**
 * Pure, fail-closed staff authorization policy.
 *
 * Authentication configuration, a verified staff identity, and the requested
 * permission are all required. There is deliberately no implicit development
 * bypass: local environments use real Supabase configuration or remain denied.
 */
export function hasStaffPermission(
    context: StaffAccessContext,
    permission: Permission,
) {
    if (!context.authConfigured || !context.identity || !permission) {
        return false;
    }
    if (context.identity.role === "admin") return true;
    const granted = context.identity.permissions;
    return (
        granted.includes(permission) ||
        (LEGACY_PERMISSION_GRANTS[permission] ?? []).some((legacy) =>
            granted.includes(legacy),
        )
    );
}

export function hasAnyStaffPermission(
    context: StaffAccessContext,
    permissions: readonly Permission[],
) {
    return permissions.some((permission) =>
        hasStaffPermission(context, permission),
    );
}

export function hasAdministrativeAccess(context: StaffAccessContext) {
    return Boolean(
        context.authConfigured && context.identity?.role === "admin",
    );
}

export function dashboardResourceAccess(context: StaffAccessContext) {
    return {
        leads: hasStaffPermission(context, "leads:read"),
        followUps: hasStaffPermission(context, "follow-ups:manage"),
        visas: hasStaffPermission(context, "visas:manage"),
        packages: hasStaffPermission(context, "packages:manage"),
        trips: hasStaffPermission(context, "trips:read"),
        finance: hasStaffPermission(context, "finance:read"),
    } as const;
}
