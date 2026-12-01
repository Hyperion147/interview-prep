import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { FollowUpManagement } from "./crud/follow-up-management";

export const instant = false;

export default async function FollowUpPage() {
    if (!(await canAccess(PERMISSIONS.followUpsManage))) redirect("/admin");
    return <FollowUpManagement />;
}
