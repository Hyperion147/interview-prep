import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { travelerDocuments, travelers } from "@/db/schema/travelers";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { createDocumentSchema } from "@/lib/validation/travelers";

export async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess(PERMISSIONS.documentsWrite)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, createDocumentSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const [traveler] = await db
        .select({ id: travelers.id })
        .from(travelers)
        .where(
            and(eq(travelers.id, body.travelerId), eq(travelers.groupId, id)),
        )
        .limit(1);
    if (!traveler)
        return Response.json({ error: "Traveler not found" }, { status: 404 });
    const [document] = await db
        .insert(travelerDocuments)
        .values({
            ...body,
            travelerId: traveler.id,
        })
        .returning();
    return Response.json(document, { status: 201 });
}
