import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import {
    leadActivities,
    leadAiInsightHistory,
    leadAutomation,
    whatsappMessages,
} from "@/db/schema/whatsapp";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { conversationCommandSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { executeConversationCommand } from "@/lib/domain/conversations";
import { domainErrorResponse } from "@/lib/domain/errors";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
    if (!(await canAccess(PERMISSIONS.conversationsRead)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [
        [lead],
        [automation],
        messages,
        history,
        activities,
        tasks,
        agentRows,
    ] = await Promise.all([
        db.select({
            id: leads.id,
            fullName: leads.fullName,
            phone: leads.phone,
            destination: leads.destination,
            status: leads.status,
            travelers: leads.travelers,
        }).from(leads).where(eq(leads.id, id)).limit(1),
        db
            .select({
                assignedAgentId: leadAutomation.assignedAgentId,
                leadScore: leadAutomation.leadScore,
                summary: leadAutomation.summary,
                version: leadAutomation.version,
            })
            .from(leadAutomation)
            .where(eq(leadAutomation.leadId, id))
            .limit(1),
        db
            .select({
                id: whatsappMessages.id,
                direction: whatsappMessages.direction,
                body: whatsappMessages.body,
                status: whatsappMessages.status,
                error: whatsappMessages.error,
                createdAt: whatsappMessages.createdAt,
            })
            .from(whatsappMessages)
            .where(eq(whatsappMessages.leadId, id))
            .orderBy(asc(whatsappMessages.createdAt))
            .limit(200),
        db
            .select({
                id: leadAiInsightHistory.id,
                summary: leadAiInsightHistory.summary,
                suggestedReply: leadAiInsightHistory.suggestedReply,
                editedReply: leadAiInsightHistory.editedReply,
                leadScore: leadAiInsightHistory.leadScore,
                scoreReasons: leadAiInsightHistory.scoreReasons,
                promptVersion: leadAiInsightHistory.promptVersion,
                model: leadAiInsightHistory.model,
                acceptedAt: leadAiInsightHistory.acceptedAt,
                createdAt: leadAiInsightHistory.createdAt,
            })
            .from(leadAiInsightHistory)
            .where(eq(leadAiInsightHistory.leadId, id))
            .orderBy(desc(leadAiInsightHistory.createdAt))
            .limit(20),
        db
            .select({
                id: leadActivities.id,
                kind: leadActivities.kind,
                body: leadActivities.body,
                createdAt: leadActivities.createdAt,
            })
            .from(leadActivities)
            .where(eq(leadActivities.leadId, id))
            .orderBy(desc(leadActivities.createdAt))
            .limit(50),
        db
            .select({
                id: followUps.id,
                title: followUps.title,
                status: followUps.status,
                scheduledAt: followUps.scheduledAt,
            })
            .from(followUps)
            .where(eq(followUps.leadId, id))
            .orderBy(desc(followUps.createdAt))
            .limit(20),
        db
            .select({ id: agents.id, fullName: agents.fullName })
            .from(agents)
            .where(eq(agents.status, "active")),
    ]);
    if (!lead)
        return Response.json({ error: "Lead not found" }, { status: 404 });
    return Response.json({
        lead,
        automation,
        messages,
        history,
        activities,
        tasks,
        agents: agentRows,
    });
}

export async function PATCH(request: Request, context: Context) {
    const authorization = await authorizeStaff(PERMISSIONS.conversationsWrite);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, conversationCommandSchema);
    if (!parsed.ok) return parsed.response;
    try { return Response.json(await executeConversationCommand(id, parsed.data, { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) })); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to change conversation" }, { status: 500 }); } }
}
