import "server-only";
import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { db } from "@/db";
import { admins, agents } from "@/db/schema/auth";
import { hasSupabaseAuthConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
    hasAdministrativeAccess,
    hasAnyStaffPermission,
    hasStaffPermission,
} from "./policy";
import type { Permission } from "./permissions";
import { getSyntheticAuthSession } from "./test-auth-context";

export type StaffIdentity = {
    authUserId: string;
    role: "admin" | "agent";
    recordId: string;
    permissions: string[];
};

export async function getStaffIdentity(
    knownAuthUserId?: string,
): Promise<StaffIdentity | null> {
    const synthetic = getSyntheticAuthSession();
    if (synthetic === undefined && !hasSupabaseAuthConfig()) return null;
    let authUserId = knownAuthUserId ?? synthetic?.authUserId;
    if (!authUserId && synthetic === undefined) {
        await connection();
        const supabase = await createClient();
        const { data } = await supabase.auth.getClaims();
        authUserId = data?.claims?.sub;
    }
    if (!authUserId) return null;
    const [admin] = await db
        .select()
        .from(admins)
        .where(eq(admins.authUserId, authUserId))
        .limit(1);
    if (admin?.isActive)
        return {
            authUserId,
            role: "admin",
            recordId: admin.id,
            permissions: ["*"],
        };
    const [agent] = await db
        .select()
        .from(agents)
        .where(eq(agents.authUserId, authUserId))
        .limit(1);
    if (agent?.status === "active")
        return {
            authUserId,
            role: "agent",
            recordId: agent.id,
            permissions: agent.permissions,
        };
    return null;
}

export async function requireAdmin() {
    const authConfigured = getSyntheticAuthSession() !== undefined || hasSupabaseAuthConfig();
    if (!authConfigured) return null;
    const identity = await getStaffIdentity();
    if (!hasAdministrativeAccess({ authConfigured, identity })) return null;
    return identity;
}

export type StaffAuthorizationResult =
    | { allowed: true; identity: StaffIdentity }
    | {
          allowed: false;
          reason:
              | "not_configured"
              | "not_staff"
              | "insufficient_permission";
      };

export async function authorizeStaff(
    permission: Permission,
): Promise<StaffAuthorizationResult> {
    const authConfigured = getSyntheticAuthSession() !== undefined || hasSupabaseAuthConfig();
    if (!authConfigured) return { allowed: false, reason: "not_configured" };
    const identity = await getStaffIdentity();
    if (!identity) return { allowed: false, reason: "not_staff" };
    return hasStaffPermission({ authConfigured, identity }, permission)
        ? { allowed: true, identity }
        : { allowed: false, reason: "insufficient_permission" };
}

export async function canAccess(permission: Permission) {
    return (await authorizeStaff(permission)).allowed;
}

export async function canAccessAny(permissions: readonly Permission[]) {
    const authConfigured = getSyntheticAuthSession() !== undefined || hasSupabaseAuthConfig();
    if (!authConfigured) return false;
    const identity = await getStaffIdentity();
    return hasAnyStaffPermission({ authConfigured, identity }, permissions);
}
