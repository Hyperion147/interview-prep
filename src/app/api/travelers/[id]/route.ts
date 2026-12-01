import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
    travelerDocuments,
    travelerGroups,
    travelers,
} from "@/db/schema/travelers";
import { visaApplications } from "@/db/schema/visas";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasStaffPermission } from "@/lib/auth/policy";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";
import { updateTravelerGroupSchema } from "@/lib/validation/travelers";
import { editTravelerGroup } from "@/lib/domain/travelers";
import { domainErrorResponse } from "@/lib/domain/errors";

export async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
) {
    const authorization = await authorizeStaff(PERMISSIONS.customersRead);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const access = { authConfigured: true, identity: authorization.identity };
    const canReadDocuments = hasStaffPermission(
        access,
        PERMISSIONS.documentsRead,
    );
    const canReadVisas = hasStaffPermission(access, PERMISSIONS.visasManage);
    const [[group], members] = await Promise.all([
        db
            .select({
                id: travelerGroups.id,
                leadId: travelerGroups.leadId,
                name: travelerGroups.name,
                customerEmail: travelerGroups.customerEmail,
                status: travelerGroups.status,
                assignedAgentId: travelerGroups.assignedAgentId,
                emergencyContact: travelerGroups.emergencyContact,
                version: travelerGroups.version,
                createdAt: travelerGroups.createdAt,
                updatedAt: travelerGroups.updatedAt,
            })
            .from(travelerGroups)
            .where(eq(travelerGroups.id, id))
            .limit(1),
        canReadDocuments
            ? db.select().from(travelers).where(eq(travelers.groupId, id)).orderBy(asc(travelers.fullName))
            : db.select({
                  id: travelers.id,
                  groupId: travelers.groupId,
                  fullName: travelers.fullName,
                  email: travelers.email,
                  phone: travelers.phone,
                  relationship: travelers.relationship,
                  dateOfBirth: travelers.dateOfBirth,
                  nationality: travelers.nationality,
                  preferences: travelers.preferences,
                  isPrimary: travelers.isPrimary,
                  version: travelers.version,
                  createdAt: travelers.createdAt,
                  updatedAt: travelers.updatedAt,
              }).from(travelers).where(eq(travelers.groupId, id)).orderBy(asc(travelers.fullName)),
    ]);
    if (!group)
        return Response.json(
            { error: "Traveler group not found" },
            { status: 404 },
        );
    const memberIds = members.map((member) => member.id);
    const documents = canReadDocuments && memberIds.length
        ? await db
              .select()
              .from(travelerDocuments)
              .where(inArray(travelerDocuments.travelerId, memberIds))
        : [];
    const visas = canReadVisas
        ? await db
              .select()
              .from(visaApplications)
              .where(eq(visaApplications.email, group.customerEmail))
        : [];
    return Response.json({ group, members, documents, visas });
}

export async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
) {
    if (!(await canAccess(PERMISSIONS.customersWrite)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, updateTravelerGroupSchema);
    if (!parsed.ok) return parsed.response;
    const { expectedVersion, ...values } = parsed.data;
    try { return Response.json(await editTravelerGroup(id, expectedVersion, values)); }
    catch (error) { try { return domainErrorResponse(error); } catch { return Response.json({ error: "Unable to update traveler group" }, { status: 500 }); } }
}
