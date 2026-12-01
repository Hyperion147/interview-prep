import { authorizeStaff } from "@/lib/auth/authorization";
import { getCustomerIdentity } from "@/lib/auth/customer-ownership";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { acceptTripProposal, confirmTripBooking, createTripProposal, reviseTripProposal } from "@/lib/domain/trips";
import { parseJson } from "@/lib/validation/http";
import { tripCommandSchema } from "@/lib/validation/trips";

export async function POST(request: Request) {
    const parsed = await parseJson(request, tripCommandSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    if (body.action === "pay")
        return Response.json({ error: "Payment cannot be recorded without verified financial evidence.", code: "FINANCIAL_VERIFICATION_REQUIRED" }, { status: 409 });

    try {
        if (body.action === "accept") {
            const customer = await getCustomerIdentity();
            if (!customer) return Response.json({ error: "Sign in to accept this proposal.", code: "UNAUTHENTICATED" }, { status: 401 });
            const result = await acceptTripProposal(body.id, body.expectedVersion, body.proposalRevision, {
                actor: customer,
                correlationId: request.headers.get("x-request-id")?.slice(0, 120),
            });
            return Response.json(result);
        }

        const authorization = await authorizeStaff(PERMISSIONS.tripsWrite);
        if (!authorization.allowed) return Response.json({ error: "Forbidden.", code: "FORBIDDEN" }, { status: 403 });
        const context = { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) };
        const result = body.action === "propose"
            ? await createTripProposal(body.id, body.expectedLeadVersion, body, context)
            : body.action === "revise"
              ? await reviseTripProposal(body.id, body.expectedVersion, body.proposalRevision, body, context)
              : await confirmTripBooking(body.id, body.expectedVersion, context);
        return Response.json(result);
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch {
            console.error("Trip command failed", error);
            return Response.json({ error: "Could not update the trip.", code: "INTERNAL_ERROR" }, { status: 500 });
        }
    }
}
