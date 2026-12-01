import { db } from "@/db";
import { and, eq, sql } from "drizzle-orm";
import { leadAutomation } from "@/db/schema/whatsapp";
import { authorizeStaff } from "@/lib/auth/authorization";
import { domainAuditEvents } from "@/db/schema/audit";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { automationUpdateSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const authorization = await authorizeStaff(PERMISSIONS.aiManage);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, automationUpdateSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const saved = await db.transaction(async (tx) => {
        const [current] = await tx.select().from(leadAutomation).where(eq(leadAutomation.leadId, id)).for("update");
        if (!current) return null;
        if (current.version !== body.expectedVersion) return "stale" as const;
        if (body.autoReplyEnabled && current.handoffRequired) return "handoff" as const;
        const [updated] = await tx.update(leadAutomation).set({ autoReplyEnabled: body.autoReplyEnabled, version: sql`${leadAutomation.version} + 1`, updatedAt: new Date() }).where(and(eq(leadAutomation.leadId, id), eq(leadAutomation.version, body.expectedVersion))).returning();
        await tx.insert(domainAuditEvents).values({ entityType: "conversation", entityId: id, command: body.autoReplyEnabled ? "resume_automation" : "pause_automation", previousState: { autoReplyEnabled: current.autoReplyEnabled, version: current.version }, newState: { autoReplyEnabled: updated.autoReplyEnabled, version: updated.version }, actorAuthUserId: authorization.identity.authUserId, actorRole: authorization.identity.role, reason: body.reason, correlationId: request.headers.get("x-request-id")?.slice(0, 120) });
        return updated;
    });
    if (!saved) return Response.json({ error: "Conversation not found" }, { status: 404 });
    if (saved === "stale") return Response.json({ error: "Conversation changed. Reload and try again." }, { status: 409 });
    if (saved === "handoff") return Response.json({ error: "Accept or resolve the human handoff before resuming automation." }, { status: 409 });
    return Response.json(saved);
}
