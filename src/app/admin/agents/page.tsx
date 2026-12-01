import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/authorization";
import { AgentManagement } from "./crud/agent-management";

export const instant = false;

export default async function AgentsPage() {
    if (!(await requireAdmin())) redirect("/admin");
    return <AgentManagement />;
}
