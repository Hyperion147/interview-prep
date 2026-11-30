import { eq } from "drizzle-orm";
import { db } from "@/db";
import { travelPackages } from "@/db/schema/packages";
import { canAccess } from "@/lib/auth/authorization";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updatePackageSchema } from "@/lib/validation/packages";

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("packages:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        const parsedParams = parseValue(await params, routeIdSchema);
        if (!parsedParams.ok) return parsedParams.response;
        const { id } = parsedParams.data;
        const parsed = await parseJson(request, updatePackageSchema);
        if (!parsed.ok) return parsed.response;
        const values: Partial<typeof travelPackages.$inferInsert> = { updatedAt: new Date() };
        const body = parsed.data;
        Object.assign(values, body);
        if (body.price !== undefined) values.price = String(body.price);
        if (body.rating !== undefined) values.rating = String(body.rating);
        const [updated] = await db
            .update(travelPackages)
            .set(values)
            .where(eq(travelPackages.id, id))
            .returning();
        return updated
            ? Response.json(updated)
            : Response.json({ error: "Package not found" }, { status: 404 });
    } catch (error) {
        const message =
            error instanceof Error ? error.message : "Unable to update package";
        console.error("PATCH /api/packages failed", error);
        return Response.json({ error: message }, { status: 500 });
    }
}
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("packages:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        const parsedParams = parseValue(await params, routeIdSchema);
        if (!parsedParams.ok) return parsedParams.response;
        const { id } = parsedParams.data;
        const [deleted] = await db
            .delete(travelPackages)
            .where(eq(travelPackages.id, id))
            .returning({ id: travelPackages.id });
        return deleted
            ? Response.json(deleted)
            : Response.json({ error: "Package not found" }, { status: 404 });
    } catch (error) {
        console.error("DELETE /api/packages failed", error);
        return Response.json(
            { error: "Unable to delete package" },
            { status: 500 },
        );
    }
}
