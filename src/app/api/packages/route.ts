import { desc } from "drizzle-orm";
import { db } from "@/db";
import { travelPackages } from "@/db/schema/packages";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { createPackage } from "@/lib/domain/packages";
import { domainErrorResponse } from "@/lib/domain/errors";
import { parseJson } from "@/lib/validation/http";
import { createPackageSchema } from "@/lib/validation/packages";

export async function GET() {
    if (!(await canAccess("packages:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        return Response.json(
            await db
                .select()
                .from(travelPackages)
                .orderBy(desc(travelPackages.createdAt)),
        );
    } catch (error) {
        console.error("GET /api/packages failed", error);
        return Response.json(
            { error: "Unable to load packages" },
            { status: 500 },
        );
    }
}

export async function POST(request: Request) {
    const authorization = await authorizeStaff("packages:manage");
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, createPackageSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(
            await createPackage(parsed.data, {
                actor: authorization.identity,
                correlationId: request.headers.get("x-request-id")?.slice(0, 120),
            }),
            { status: 201 },
        );
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to create package" }, { status: 500 }); }
    }
}
