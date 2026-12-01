import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { leads } from "@/db/schema/leads";
import { leadAutomation } from "@/db/schema/whatsapp";
import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";

export async function GET() {
    const authorization = await authorizeStaff(PERMISSIONS.conversationsRead);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const conversations = await db
        .select({
            id: leads.id,
            fullName: leads.fullName,
            phone: leads.phone,
            destination: leads.destination,
            status: leads.status,
            assignedAgentId: leadAutomation.assignedAgentId,
            assignedAgentName: agents.fullName,
            inboxStatus: sql<string>`coalesce(${leadAutomation.inboxStatus}, 'open')`,
            important: sql<boolean>`coalesce(${leadAutomation.important}, false)`,
            handoffRequired: sql<boolean>`coalesce(${leadAutomation.handoffRequired}, false)`,
            handoffReason: leadAutomation.handoffReason,
            version: leadAutomation.version,
            assignedToMe: sql<boolean>`coalesce(${leadAutomation.assignedAgentId} = ${authorization.identity.role === "agent" ? authorization.identity.recordId : null}, false)`,
            leadScore: sql<number>`coalesce(${leadAutomation.leadScore}, 0)`,
            aiPriority: leadAutomation.priority,
            summary: leadAutomation.summary,
            lastViewedAt: leadAutomation.lastViewedAt,
            lastMessage: sql<
                string | null
            >`(select body from whatsapp_messages where lead_id=${leads.id} order by created_at desc limit 1)`,
            lastMessageAt: sql<Date | null>`(select created_at from whatsapp_messages where lead_id=${leads.id} order by created_at desc limit 1)`,
            lastDirection: sql<
                string | null
            >`(select direction::text from whatsapp_messages where lead_id=${leads.id} order by created_at desc limit 1)`,
            unreadCount: sql<number>`(select count(*)::int from whatsapp_messages where lead_id=${leads.id} and direction='inbound' and created_at > coalesce(${leadAutomation.lastViewedAt}, to_timestamp(0)))`,
            awaitingStaffResponse: sql<boolean>`coalesce(${leadAutomation.lastInboundAt} > coalesce(${leadAutomation.lastOutboundAt}, to_timestamp(0)), false)`,
            failedOutboundCount: sql<number>`(select count(*)::int from whatsapp_messages where lead_id=${leads.id} and direction='outbound' and status='failed')`,
        })
        .from(leads)
        .innerJoin(leadAutomation, eq(leadAutomation.leadId, leads.id))
        .leftJoin(agents, eq(agents.id, leadAutomation.assignedAgentId))
        .orderBy(
            desc(
                sql`(select created_at from whatsapp_messages where lead_id=${leads.id} order by created_at desc limit 1)`,
            ),
        );
    return Response.json(conversations);
}
