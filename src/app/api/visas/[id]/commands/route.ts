import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { executeVisaCommand } from "@/lib/domain/visas";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { visaCommandSchema } from "@/lib/validation/visas";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const authorization = await authorizeStaff(PERMISSIONS.visasManage);
    if (!authorization.allowed) return Response.json({ error: "Forbidden", code: "FORBIDDEN" }, { status: 403 });
    const params = parseValue(await context.params, routeIdSchema);
    if (!params.ok) return params.response;
    const parsed = await parseJson(request, visaCommandSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(await executeVisaCommand(params.data.id, parsed.data, { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) }));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to change visa state", code: "INTERNAL_ERROR" }, { status: 500 }); }
    }
}
