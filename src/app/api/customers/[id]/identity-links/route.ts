import { requireAdmin } from "@/lib/auth/authorization";
import { linkCustomerAuthIdentity, revokeCustomerAuthIdentity } from "@/lib/domain/customers";
import { domainErrorResponse } from "@/lib/domain/errors";
import { parseJson } from "@/lib/validation/http";
import { linkCustomerIdentitySchema, revokeCustomerIdentitySchema } from "@/lib/validation/customers";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const identity = await requireAdmin();
    if (!identity) return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, linkCustomerIdentitySchema);
    if (!parsed.ok) return parsed.response;
    try {
        const link = await linkCustomerAuthIdentity((await params).id, { ...parsed.data, source: "staff" }, { actor: identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) });
        return Response.json({ id: link.id, customerId: link.customerId, provider: link.provider, status: link.status }, { status: 201 });
    } catch (error) { return domainErrorResponse(error); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
    const identity = await requireAdmin();
    if (!identity) return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, revokeCustomerIdentitySchema);
    if (!parsed.ok) return parsed.response;
    const linkId = new URL(request.url).searchParams.get("linkId");
    if (!linkId || !/^[0-9a-f-]{36}$/i.test(linkId)) return Response.json({ error: "Valid linkId is required" }, { status: 400 });
    try {
        const link = await revokeCustomerAuthIdentity((await params).id, linkId, parsed.data.reason, { actor: identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) });
        return Response.json({ id: link.id, status: link.status });
    } catch (error) { return domainErrorResponse(error); }
}
