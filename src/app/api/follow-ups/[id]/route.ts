import { canAccess } from "@/lib/auth/authorization";
import { routeIdSchema } from "@/lib/validation/common";
import { updateFollowUpSchema } from "@/lib/validation/follow-ups";
import { parseJson, parseValue } from "@/lib/validation/http";
import { editFollowUp } from "@/lib/domain/follow-ups";
import { domainErrorResponse } from "@/lib/domain/errors";

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("follow-ups:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        const parsedParams = parseValue(await params, routeIdSchema);
        if (!parsedParams.ok) return parsedParams.response;
        const { id } = parsedParams.data;
        const parsed = await parseJson(request, updateFollowUpSchema);
        if (!parsed.ok) return parsed.response;
        const body = parsed.data;
        const { expectedVersion, ...values } = body;
        return Response.json(await editFollowUp(id, expectedVersion, values));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch { return Response.json({ error: "Unable to update follow-up", code: "INTERNAL_ERROR" }, { status: 500 }); }
    }
}
export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("follow-ups:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    return Response.json(
        { error: "Follow-ups retain activity history. Cancel the follow-up instead of deleting it.", code: "HISTORY_RETENTION_REQUIRED" },
        { status: 409 },
    );
}
