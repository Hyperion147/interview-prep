import "server-only";
import { connection } from "next/server";
import { hasSupabaseAuthConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
    normalizeCustomerEmail,
    type CustomerIdentity,
} from "./customer-policy";

export { ownsCustomerEmail } from "./customer-policy";

export async function getCustomerIdentity(): Promise<CustomerIdentity | null> {
    if (!hasSupabaseAuthConfig()) return null;
    await connection();
    const { data, error } = await (await createClient()).auth.getUser();
    const user = data.user;
    if (error || !user?.id || !user.email || !user.email_confirmed_at) {
        return null;
    }
    return {
        authUserId: user.id,
        verifiedEmail: normalizeCustomerEmail(user.email),
    };
}
