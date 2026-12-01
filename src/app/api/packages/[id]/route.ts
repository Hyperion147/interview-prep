import { authorizeStaff } from "@/lib/auth/authorization";
import { domainErrorResponse } from "@/lib/domain/errors";
import { editPackage } from "@/lib/domain/packages";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updatePackageSchema } from "@/lib/validation/packages";

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const authorization = await authorizeStaff("packages:manage");
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const parsed = await parseJson(request, updatePackageSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(await editPackage(parsedParams.data.id, parsed.data, {
            actor: authorization.identity,
            correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        }));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to update package" }, { status: 500 }); }
    }
}
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await authorizeStaff("packages:manage")).allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    return Response.json(
        {
            error: "Packages retain catalogue history. Retire the package instead.",
            code: "HISTORY_RETENTION_REQUIRED",
        },
        { status: 409 },
    );
}
