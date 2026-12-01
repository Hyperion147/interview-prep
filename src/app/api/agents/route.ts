import { desc, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { travelerGroups } from "@/db/schema/travelers";
import { leadAutomation } from "@/db/schema/whatsapp";
import { requireAdmin } from "@/lib/auth/authorization";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeAgentPermissions } from "@/lib/auth/permissions";
import { createAgentSchema } from "@/lib/validation/agents";
import { parseJson } from "@/lib/validation/http";

export async function GET() {
    if (!(await requireAdmin()))
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    return Response.json(
        await db.select({
            agent: agents,
            activeGroups: sql<number>`(select count(*)::int from ${travelerGroups} where ${travelerGroups.assignedAgentId}=${agents.id} and ${travelerGroups.status} not in ('completed','cancelled'))`,
            openConversations: sql<number>`(select count(*)::int from ${leadAutomation} where ${leadAutomation.assignedAgentId}=${agents.id} and ${leadAutomation.inboxStatus}='open')`,
            handoffs: sql<number>`(select count(*)::int from ${leadAutomation} where ${leadAutomation.assignedAgentId}=${agents.id} and ${leadAutomation.handoffRequired})`,
        }).from(agents).orderBy(desc(agents.createdAt)).then((rows) => rows.map(({ agent, ...workload }) => ({ ...agent, ...workload }))),
    );
}

export async function POST(request: Request) {
    const admin = await requireAdmin();
    if (!admin)
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    const parsed = await parseJson(request, createAgentSchema);
    if (!parsed.ok) return parsed.response;
    const { email, password, fullName, phone, permissions } = parsed.data;
    const supabase = createAdminClient();
    const { data, error } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
        app_metadata: { role: "agent" },
    });
    if (error) return Response.json({ error: error.message }, { status: 400 });
    try {
        const [created] = await db
            .insert(agents)
            .values({
                authUserId: data.user.id,
                createdByAdminId: admin.recordId,
                email,
                fullName,
                phone: phone || null,
                role: "agent",
                status: "active",
                permissions: sanitizeAgentPermissions(permissions),
            })
            .returning();
        return Response.json(created, { status: 201 });
    } catch (error) {
        await supabase.auth.admin.deleteUser(data.user.id);
        console.error(error);
        return Response.json(
            { error: "Unable to save agent authorization" },
            { status: 400 },
        );
    }
}
