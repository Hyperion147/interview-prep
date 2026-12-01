import { authorizeStaff } from "@/lib/auth/authorization";
import { createCustomer } from "@/lib/domain/customers";
import { parseJson } from "@/lib/validation/http";
import { domainErrorResponse } from "@/lib/domain/errors";
import { createCustomerSchema } from "@/lib/validation/customers";

export async function POST(request: Request) {
    const authorization = await authorizeStaff("customers:write");
    if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, createCustomerSchema);
    if (!parsed.ok) return parsed.response;
    try {
        const customer = await createCustomer({ ...parsed.data, creationSource: "staff" }, { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) });
        return Response.json(customer, { status: 201 });
    } catch (error) { return domainErrorResponse(error); }
}
