import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { PackageManagement } from "./crud/package-management";

export const instant = false;

export default async function PackagesPage() {
    if (!(await canAccess(PERMISSIONS.packagesManage))) redirect("/admin");
    return <PackageManagement />;
}
