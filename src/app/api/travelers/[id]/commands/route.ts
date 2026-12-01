import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { executeTravelerGroupCommand } from "@/lib/domain/travelers";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { travelerGroupCommandSchema } from "@/lib/validation/travelers";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const authorization = await authorizeStaff(PERMISSIONS.customersWrite); if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    const params = parseValue(await context.params, routeIdSchema); if (!params.ok) return params.response;
    const parsed = await parseJson(request, travelerGroupCommandSchema); if (!parsed.ok) return parsed.response;
    try { return Response.json(await executeTravelerGroupCommand(params.data.id, parsed.data, { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) })); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to change traveler group" }, { status: 500 }); } }
}
