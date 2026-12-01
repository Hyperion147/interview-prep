import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { LeadManager } from "./crud/lead-manager";

export const instant = false;

export default async function LeadsPage() {
  if (!(await canAccess(PERMISSIONS.leadsRead))) redirect("/admin");
  const [canWrite, canUseAi, canManageAutomation, canReadFinance] = await Promise.all([
    canAccess(PERMISSIONS.leadsWrite),
    canAccess(PERMISSIONS.aiGenerate),
    canAccess(PERMISSIONS.whatsappSettingsManage),
    canAccess(PERMISSIONS.financeRead),
  ]);
  return <LeadManager canWrite={canWrite} canUseAi={canUseAi} canManageAutomation={canManageAutomation} canReadFinance={canReadFinance} />;
}
