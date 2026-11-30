import { eq } from "drizzle-orm";
import { db } from "@/db";
import { leads } from "@/db/schema/leads";
import { canAccess } from "@/lib/auth/authorization";
import { parseJson, parseValue } from "@/lib/validation/http";
import { routeIdSchema } from "@/lib/validation/common";
import { updateLeadSchema } from "@/lib/validation/leads";
import { editLead } from "@/lib/domain/leads";
import { domainErrorResponse } from "@/lib/domain/errors";

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("leads:read")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [lead] = await db
        .select()
        .from(leads)
        .where(eq(leads.id, id))
        .limit(1);
    return lead
        ? Response.json(lead)
        : Response.json({ error: "Not found" }, { status: 404 });
}

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("leads:write")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, updateLeadSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    try {
        const { expectedVersion, ...editable } = body;
        const values: Partial<typeof leads.$inferInsert> = {};
        if (editable.fullName !== undefined) values.fullName = editable.fullName;
        if (editable.email !== undefined) values.email = editable.email;
        if (editable.phone !== undefined) values.phone = editable.phone;
        if (editable.destination !== undefined) values.destination = editable.destination;
        if (editable.source !== undefined) values.source = editable.source;
        if (editable.travelers !== undefined) values.travelers = editable.travelers;
        if (editable.estimatedValue !== undefined) values.estimatedValue = String(editable.estimatedValue);
        if (editable.notes !== undefined) values.notes = editable.notes;
        if (editable.nextFollowUpAt !== undefined)
            values.nextFollowUpAt = editable.nextFollowUpAt ? new Date(editable.nextFollowUpAt) : null;
        return Response.json(await editLead(id, expectedVersion, values));
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch (unexpected) {
            console.error("Failed to update lead:", unexpected);
            return Response.json({ error: "Failed to update lead", code: "INTERNAL_ERROR" }, { status: 500 });
        }
    }
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess("leads:write")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    return Response.json(
        { error: "Leads retain customer history. Close the lead as lost instead of deleting it.", code: "HISTORY_RETENTION_REQUIRED" },
        { status: 409 },
    );
}
