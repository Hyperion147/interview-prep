import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { VisaManagement } from "./crud/visa-management";

export const instant = false;

export default async function VisasPage() {
    if (!(await canAccess(PERMISSIONS.visasManage))) redirect("/admin");
    return <VisaManagement />;
}
