import { authorizeStaff } from "@/lib/auth/authorization";
import { domainErrorResponse } from "@/lib/domain/errors";
import { executePackageCommand } from "@/lib/domain/packages";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { packageCommandSchema } from "@/lib/validation/packages";

export async function POST(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    const authorization = await authorizeStaff("packages:manage");
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const parsed = await parseJson(request, packageCommandSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(await executePackageCommand(
            parsedParams.data.id,
            parsed.data,
            {
                actor: authorization.identity,
                correlationId: request.headers.get("x-request-id")?.slice(0, 120),
            },
        ));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to change package lifecycle" }, { status: 500 }); }
    }
}
