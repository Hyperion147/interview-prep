import { Suspense } from "react";
import { AdminPage } from "@/components/shared/admin-page";
import { redirect } from "next/navigation";
import { AdminSkeleton } from "@/components/admin-skeleton";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { InboxWorkspace } from "./inbox-workspace";

// Permission checks read the request-bound Supabase session before the inbox
// can render. Keep this route blocking rather than attempting to prerender it.
export const instant = false;

export default async function InboxPage() {
    if (!(await canAccess(PERMISSIONS.conversationsRead))) redirect("/admin");
    return <AdminPage title="Inbox" variant="workspace" hideHeader className="min-h-[652px]">
        <Suspense fallback={<AdminSkeleton variant="cards" label="Loading inbox" />}>
            <InboxWorkspace />
        </Suspense>
    </AdminPage>;
}
