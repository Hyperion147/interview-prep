import { Suspense } from "react";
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
    return <main className="h-[calc(100dvh-3rem)] min-h-[652px] overflow-hidden bg-white">
        <Suspense fallback={<AdminSkeleton variant="cards" label="Loading inbox" />}>
            <InboxWorkspace />
        </Suspense>
    </main>;
}
