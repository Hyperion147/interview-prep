import { redirect } from "next/navigation";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";

export const instant = false;

export default async function VisaDetailLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    if (!(await canAccess(PERMISSIONS.visasManage))) redirect("/admin");
    return children;
}
