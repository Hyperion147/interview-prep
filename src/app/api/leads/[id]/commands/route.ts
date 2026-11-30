import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { executeLeadCommand } from "@/lib/domain/leads";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { leadCommandSchema } from "@/lib/validation/leads";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const authorization = await authorizeStaff(PERMISSIONS.leadsWrite);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const parsed = await parseJson(request, leadCommandSchema);
    if (!parsed.ok) return parsed.response;
    try {
        const result = await executeLeadCommand(parsedParams.data.id, parsed.data, {
            actor: authorization.identity,
            correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        });
        return Response.json(result);
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to change lead state", code: "INTERNAL_ERROR" }, { status: 500 }); }
    }
}
