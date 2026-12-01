import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createConversationNote } from "@/lib/domain/conversations";
import { domainErrorResponse } from "@/lib/domain/errors";
import { noteSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function POST(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const authorization = await authorizeStaff(PERMISSIONS.conversationsWrite);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, noteSchema);
    if (!parsed.ok) return parsed.response;
    try {
        return Response.json(
            await createConversationNote(id, parsed.data.note, {
                actor: authorization.identity,
                correlationId: request.headers.get("x-request-id")?.slice(0, 120),
            }),
            { status: 201 },
        );
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to create note" }, { status: 500 }); }
    }
}
