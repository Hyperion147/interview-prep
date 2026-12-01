import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { leadAiInsightHistory, leadAutomation } from "@/db/schema/whatsapp";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { generateLeadInsight } from "@/lib/crm/lead-ai";
import { acceptInsightSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
    if (!(await canAccess("leads:read")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [[insight], history] = await Promise.all([
        db
            .select()
            .from(leadAutomation)
            .where(eq(leadAutomation.leadId, id))
            .limit(1),
        db
            .select()
            .from(leadAiInsightHistory)
            .where(eq(leadAiInsightHistory.leadId, id))
            .orderBy(desc(leadAiInsightHistory.createdAt))
            .limit(20),
    ]);
    return Response.json({ insight: insight ?? null, history });
}

export async function PATCH(request: Request, context: Context) {
    if (!(await canAccess(PERMISSIONS.aiGenerate)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, acceptInsightSchema);
    if (!parsed.ok) return parsed.response;
    const { historyId, editedReply = null } = parsed.data;
    const [updated] = await db
        .update(leadAiInsightHistory)
        .set({ acceptedAt: new Date(), editedReply })
        .where(
            and(
                eq(leadAiInsightHistory.id, historyId),
                eq(leadAiInsightHistory.leadId, id),
            ),
        )
        .returning();
    if (!updated)
        return Response.json({ error: "Insight not found" }, { status: 404 });
    return Response.json(updated);
}

export async function POST(_request: Request, context: Context) {
    if (!(await canAccess(PERMISSIONS.aiGenerate)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    try {
        const insight = await generateLeadInsight(id);
        return insight
            ? Response.json(insight)
            : Response.json({ error: "Lead not found" }, { status: 404 });
    } catch (error) {
        console.error("Lead summary failed", error);
        return Response.json(
            { error: "Gemini could not summarize this lead" },
            { status: 502 },
        );
    }
}
