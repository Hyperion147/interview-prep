import { eq } from "drizzle-orm";
import { db } from "@/db";
import { travelerGroups } from "@/db/schema/travelers";
import { travelers } from "@/db/schema/travelers";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { createTravelerSchema } from "@/lib/validation/travelers";

export async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess(PERMISSIONS.customersWrite)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, createTravelerSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const [group] = await db
        .select({ id: travelerGroups.id })
        .from(travelerGroups)
        .where(eq(travelerGroups.id, id))
        .limit(1);
    if (!group)
        return Response.json({ error: "Traveler group not found" }, { status: 404 });
    if (
        (body.passportLast4 || body.passportCountry || body.passportExpiry) &&
        !(await canAccess(PERMISSIONS.documentsWrite))
    )
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const [traveler] = await db
        .insert(travelers)
        .values({
            ...body,
            groupId: id,
            email: body.email || null,
            phone: body.phone || null,
            dateOfBirth: body.dateOfBirth || null,
            nationality: body.nationality || null,
            passportLast4: body.passportLast4 || null,
            passportCountry: body.passportCountry || null,
            passportExpiry: body.passportExpiry || null,
        })
        .returning();
    return Response.json(traveler, { status: 201 });
}
