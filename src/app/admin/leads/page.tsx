import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { LeadManager } from "./crud/lead-manager";

export default async function LeadsPage() {
  if (!(await canAccess(PERMISSIONS.leadsRead))) redirect("/admin");
  const [canWrite, canUseAi, canManageAutomation] = await Promise.all([
    canAccess(PERMISSIONS.leadsWrite),
    canAccess(PERMISSIONS.aiGenerate),
    canAccess(PERMISSIONS.whatsappSettingsManage),
  ]);
  return <LeadManager canWrite={canWrite} canUseAi={canUseAi} canManageAutomation={canManageAutomation} />;
}
