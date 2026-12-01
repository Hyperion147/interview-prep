import { requireAdmin } from "@/lib/auth/authorization";
import { updateAgentSchema } from "@/lib/validation/agents";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { domainErrorResponse } from "@/lib/domain/errors";
import { editAgentProfile, getAgentWorkload } from "@/lib/domain/agents";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    if (!(await requireAdmin())) return Response.json({ error: "Admin access required" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    try { return Response.json(await getAgentWorkload(parsedParams.data.id)); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to load agent workload" }, { status: 500 }); } }
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await requireAdmin()))
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, updateAgentSchema);
    if (!parsed.ok) return parsed.response;
    const { expectedVersion, ...body } = parsed.data;
    try { return Response.json(await editAgentProfile(id, expectedVersion, { ...body, ...(body.phone !== undefined ? { phone: body.phone || null } : {}) })); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to update agent" }, { status: 500 }); } }
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await requireAdmin()))
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    return Response.json({ error: "Agent history must be retained. Suspend the account instead.", code: "HISTORY_RETENTION_REQUIRED" }, { status: 409 });
}
