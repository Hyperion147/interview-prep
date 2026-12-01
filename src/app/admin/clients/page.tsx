import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { TravelersWorkspace } from "./travelers-workspace";

export const instant = false;

export default async function ClientsPage() {
    if (!(await canAccess(PERMISSIONS.customersRead))) redirect("/admin");
    const [canWrite, canReadDocuments, canWriteDocuments, canManageVisas] =
        await Promise.all([
            canAccess(PERMISSIONS.customersWrite),
            canAccess(PERMISSIONS.documentsRead),
            canAccess(PERMISSIONS.documentsWrite),
            canAccess(PERMISSIONS.visasManage),
        ]);
    return <TravelersWorkspace canWrite={canWrite} canReadDocuments={canReadDocuments} canWriteDocuments={canWriteDocuments} canManageVisas={canManageVisas} />;
}
