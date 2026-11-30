import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AdminSidebar } from "@/components/admin-sidebar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getStaffIdentity } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseAuthConfig } from "@/lib/supabase/config";
import { connection } from "next/server";

export const instant = false;

export default async function AdminLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const configured = hasSupabaseAuthConfig();
    if (!configured) {
        return (
            <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
                <Card className="w-full max-w-md text-center">
                    <CardHeader>
                        <div className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-700">
                            <ShieldAlert className="size-6" />
                        </div>
                        <CardTitle>Staff access is unavailable</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <p className="text-sm text-muted-foreground">
                            Authentication is not configured for this
                            environment. No CRM data has been loaded.
                        </p>
                        <Button nativeButton={false} render={<Link href="/" />}>
                            Return to website
                        </Button>
                    </CardContent>
                </Card>
            </main>
        );
    }
    await connection();
    const claims = (await (await createClient()).auth.getClaims()).data?.claims;
    const authUserId = claims?.sub;
    const identity = authUserId ? await getStaffIdentity(authUserId) : null;
    if (!identity) {
        // Distinguish signed-out visitors from customers who are signed in but
        // do not have a staff account, so they are not trapped on the staff
        // login screen.
        redirect(authUserId ? "/portal" : "/auth/login?audience=staff");
    }
    return (
        <div className="crm-workspace min-h-screen bg-slate-50 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
            <Suspense
                fallback={
                    <div className="hidden border-r border-slate-200 bg-white lg:block" />
                }
            >
                <AdminSidebar
                    role={identity.role}
                    permissions={identity.permissions}
                />
            </Suspense>
            <div className="min-w-0">{children}</div>
        </div>
    );
}
