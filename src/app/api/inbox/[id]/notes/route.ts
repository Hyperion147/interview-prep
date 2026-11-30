import { db } from "@/db";
import { leadActivities } from "@/db/schema/whatsapp";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { noteSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess(PERMISSIONS.conversationsWrite)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, noteSchema);
    if (!parsed.ok) return parsed.response;
    const { note } = parsed.data;
    const [created] = await db
        .insert(leadActivities)
        .values({ leadId: id, kind: "note", body: note })
        .returning();
    return Response.json(created, { status: 201 });
}
