import { eq } from "drizzle-orm";
import { db } from "@/db";
import { visaApplications } from "@/db/schema/visas";
import { canAccess } from "@/lib/auth/authorization";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updateVisaSchema } from "@/lib/validation/visas";
import { editVisa } from "@/lib/domain/visas";
import { domainErrorResponse } from "@/lib/domain/errors";

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("visas:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [application] = await db
        .select()
        .from(visaApplications)
        .where(eq(visaApplications.id, id))
        .limit(1);
    return application
        ? Response.json(application)
        : Response.json({ error: "Not found" }, { status: 404 });
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("visas:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, updateVisaSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const { expectedVersion, applicationValue, ...plainFields } = body;
    try {
        return Response.json(await editVisa(id, expectedVersion, {
            ...plainFields,
            ...(applicationValue !== undefined ? { applicationValue: String(applicationValue) } : {}),
        }));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Failed to update visa application", code: "INTERNAL_ERROR" }, { status: 500 }); }
    }
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("visas:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    return Response.json({ error: "Visa applications retain operational history. Complete or unpublish the application instead.", code: "HISTORY_RETENTION_REQUIRED" }, { status: 409 });
}
