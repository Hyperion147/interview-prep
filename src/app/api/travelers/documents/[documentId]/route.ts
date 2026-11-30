import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { documentRouteIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updateDocumentSchema } from "@/lib/validation/travelers";
import { domainErrorResponse } from "@/lib/domain/errors";
import { executeTravelerDocumentCommand } from "@/lib/domain/visa-documents";

export async function PATCH(
    request: Request,
    context: { params: Promise<{ documentId: string }> },
) {
    const authorization = await authorizeStaff(PERMISSIONS.documentsWrite);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, documentRouteIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { documentId } = parsedParams.data;
    const parsed = await parseJson(request, updateDocumentSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    try {
        return Response.json(await executeTravelerDocumentCommand(documentId, body, {
            actor: authorization.identity,
            correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        }));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to review document", code: "INTERNAL_ERROR" }, { status: 500 }); }
    }
}
