import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { domainErrorResponse } from "@/lib/domain/errors";
import { editTraveler, removeTraveler } from "@/lib/domain/travelers";
import { z } from "zod";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updateTravelerSchema } from "@/lib/validation/travelers";
const paramsSchema = z.object({ id: z.string().uuid(), memberId: z.string().uuid() }).strict();
type Context = { params: Promise<{ id: string; memberId: string }> };
export async function PATCH(request: Request, context: Context) {
    const authorization = await authorizeStaff(PERMISSIONS.customersWrite); if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    const params = parseValue(await context.params, paramsSchema); if (!params.ok) return params.response;
    const parsed = await parseJson(request, updateTravelerSchema); if (!parsed.ok) return parsed.response;
    const sensitive = [parsed.data.passportLast4, parsed.data.passportCountry, parsed.data.passportExpiry].some((value) => value !== undefined);
    if (sensitive && !(await authorizeStaff(PERMISSIONS.documentsWrite)).allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    const { expectedVersion, ...values } = parsed.data;
    try { return Response.json(await editTraveler(params.data.id, params.data.memberId, expectedVersion, values)); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to update traveler" }, { status: 500 }); } }
}
export async function DELETE(_request: Request, context: Context) {
    const authorization = await authorizeStaff(PERMISSIONS.customersWrite); if (!authorization.allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
    const params = parseValue(await context.params, paramsSchema); if (!params.ok) return params.response;
    try { return Response.json(await removeTraveler(params.data.id, params.data.memberId)); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to remove traveler" }, { status: 500 }); } }
}
