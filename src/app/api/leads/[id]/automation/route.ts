import { db } from "@/db";
import { leadAutomation } from "@/db/schema/whatsapp";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { automationUpdateSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess(PERMISSIONS.aiManage)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, automationUpdateSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const values = {
        ...(typeof body.autoReplyEnabled === "boolean"
            ? { autoReplyEnabled: body.autoReplyEnabled }
            : {}),
        ...(typeof body.handoffRequired === "boolean"
            ? { handoffRequired: body.handoffRequired }
            : {}),
        ...(body.markViewed === true ? { lastViewedAt: new Date() } : {}),
        updatedAt: new Date(),
    };
    const [saved] = await db
        .insert(leadAutomation)
        .values({ leadId: id, ...values })
        .onConflictDoUpdate({ target: leadAutomation.leadId, set: values })
        .returning();
    return Response.json(saved);
}
