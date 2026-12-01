import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { addVisaChecklistItem, executeChecklistCommand, getVisaChecklistWorkspace } from "@/lib/domain/visa-documents";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { checklistItemSchema, createChecklistItemSchema } from "@/lib/validation/travelers";

type Context = { params: Promise<{ id: string }> };
async function authorize(context: Context) {
    return {
        authorization: await authorizeStaff(PERMISSIONS.visasManage),
        params: parseValue(await context.params, routeIdSchema),
    };
}
export async function GET(_request: Request, context: Context) {
    const { authorization, params } = await authorize(context);
    if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (!params.ok) return params.response;
    try { return Response.json(await getVisaChecklistWorkspace(params.data.id)); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to load checklist" }, { status: 500 }); } }
}
export async function POST(request: Request, context: Context) {
    const { authorization, params } = await authorize(context);
    if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (!params.ok) return params.response;
    const parsed = await parseJson(request, createChecklistItemSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(await addVisaChecklistItem(params.data.id, parsed.data, {
            actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        }), { status: 201 });
    } catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to add requirement" }, { status: 500 }); } }
}
export async function PATCH(request: Request, context: Context) {
    const { authorization, params } = await authorize(context);
    if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    if (!params.ok) return params.response;
    const parsed = await parseJson(request, checklistItemSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(await executeChecklistCommand(params.data.id, parsed.data, {
            actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        }));
    } catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to review document" }, { status: 500 }); } }
}
