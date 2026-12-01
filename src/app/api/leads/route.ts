import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { leads } from "@/db/schema/leads";
import { leadAutomation } from "@/db/schema/whatsapp";
import { tripWorkflow } from "@/db/schema/trip-workflow";
import { canAccess } from "@/lib/auth/authorization";
import { parseJson } from "@/lib/validation/http";
import { createLeadSchema } from "@/lib/validation/leads";

export async function GET() {
    if (!(await canAccess("leads:read")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const canReadFinance = await canAccess("finance:read");
    const rows = await db
        .select({
            id: leads.id,
            version: leads.version,
            fullName: leads.fullName,
            email: leads.email,
            phone: leads.phone,
            destination: leads.destination,
            status: leads.status,
            source: leads.source,
            travelers: leads.travelers,
            estimatedValue: canReadFinance
                ? leads.estimatedValue
                : sql<string | null>`null`,
            notes: leads.notes,
            nextFollowUpAt: leads.nextFollowUpAt,
            createdAt: leads.createdAt,
            updatedAt: leads.updatedAt,
            handoffRequired: sql<boolean>`coalesce(${leadAutomation.handoffRequired}, false)`,
            aiPriority: leadAutomation.priority,
            unreadWhatsApp: sql<number>`(
            select count(*)::int from whatsapp_messages wm
            where wm.lead_id = ${leads.id}
              and wm.direction = 'inbound'
              and wm.created_at > coalesce(${leadAutomation.lastViewedAt}, to_timestamp(0))
        )`,
            lastWhatsAppMessage: sql<string | null>`(
            select wm.body from whatsapp_messages wm
            where wm.lead_id = ${leads.id}
            order by wm.created_at desc limit 1
        )`,
            whatsappDeliveryFailed: sql<boolean>`exists(
            select 1 from whatsapp_messages wm
            where wm.lead_id = ${leads.id} and wm.status = 'failed'
        )`,
            tripStage: tripWorkflow.stage,
            proposalRevision: tripWorkflow.proposalRevision,
            acceptedRevision: tripWorkflow.acceptedRevision,
            pendingSalesTasks: sql<number>`(select count(*)::int from follow_ups f where f.lead_id = ${leads.id} and f.category = 'sales' and f.status in ('scheduled', 'missed'))`,
            pendingOperationalTasks: sql<number>`(select count(*)::int from follow_ups f where f.lead_id = ${leads.id} and f.category = 'operations' and f.status in ('scheduled', 'missed'))`,
        })
        .from(leads)
        .leftJoin(leadAutomation, eq(leadAutomation.leadId, leads.id))
        .leftJoin(tripWorkflow, eq(tripWorkflow.leadId, leads.id))
        .orderBy(desc(leads.createdAt));
    return Response.json(rows);
}

export async function POST(request: Request) {
    if (!(await canAccess("leads:write")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, createLeadSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const canReadFinance = await canAccess("finance:read");
    if (body.estimatedValue !== 0 && !canReadFinance)
        return Response.json({ error: "Financial permission required" }, { status: 403 });
    try {
        const [created] = await db
            .insert(leads)
            .values({
                fullName: body.fullName,
                email: body.email,
                phone: body.phone,
                destination: body.destination,
                status: body.status ?? "new",
                source: body.source ?? "website",
                travelers: body.travelers,
                estimatedValue: String(body.estimatedValue),
                notes: body.notes,
                nextFollowUpAt: body.nextFollowUpAt ? new Date(body.nextFollowUpAt) : null,
            })
            .returning();
        return Response.json(
            canReadFinance ? created : { ...created, estimatedValue: null },
            { status: 201 },
        );
    } catch (error) {
        console.error("Failed to create lead:", error);
        return Response.json(
            { error: "Failed to create lead" },
            { status: 500 },
        );
    }
}
