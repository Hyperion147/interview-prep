import { requireAdmin } from "@/lib/auth/authorization";
import { executeAgentCommand } from "@/lib/domain/agents";
import { domainErrorResponse } from "@/lib/domain/errors";
import { agentCommandSchema } from "@/lib/validation/agents";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
    const admin = await requireAdmin();
    if (!admin) return Response.json({ error: "Admin access required" }, { status: 403 });
    const params = parseValue(await context.params, routeIdSchema); if (!params.ok) return params.response;
    const parsed = await parseJson(request, agentCommandSchema); if (!parsed.ok) return parsed.response;
    try { return Response.json(await executeAgentCommand(params.data.id, parsed.data, { actor: admin, correlationId: request.headers.get("x-request-id")?.slice(0, 120) })); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to change agent lifecycle" }, { status: 500 }); } }
}
