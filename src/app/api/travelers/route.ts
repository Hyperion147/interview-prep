import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { leads } from "@/db/schema/leads";
import { travelerGroups, travelers } from "@/db/schema/travelers";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { hasStaffPermission } from "@/lib/auth/policy";
import { parseJson } from "@/lib/validation/http";
import { createTravelerGroupSchema } from "@/lib/validation/travelers";

export async function GET() {
    const authorization = await authorizeStaff(PERMISSIONS.customersRead);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const canReadDocuments = hasStaffPermission(
        { authConfigured: true, identity: authorization.identity },
        PERMISSIONS.documentsRead,
    );
    const baseSelection = {
        id: travelerGroups.id,
        name: travelerGroups.name,
        customerEmail: travelerGroups.customerEmail,
        status: travelerGroups.status,
        leadId: travelerGroups.leadId,
        version: travelerGroups.version,
        destination: leads.destination,
        memberCount: sql<number>`(select count(*)::int from travelers where group_id=${travelerGroups.id})`,
    };
    const query = canReadDocuments
        ? db.select({
              ...baseSelection,
              missingDocuments: sql<number>`(select count(*)::int from traveler_documents d join travelers t on t.id=d.traveler_id where t.group_id=${travelerGroups.id} and d.status in ('requested','rejected','expired'))`,
              awaitingReview: sql<number>`(select count(*)::int from traveler_documents d join travelers t on t.id=d.traveler_id where t.group_id=${travelerGroups.id} and d.status in ('uploaded','under_review'))`,
              rejectedDocuments: sql<number>`(select count(*)::int from traveler_documents d join travelers t on t.id=d.traveler_id where t.group_id=${travelerGroups.id} and d.status='rejected')`,
              expiredDocuments: sql<number>`(select count(*)::int from traveler_documents d join travelers t on t.id=d.traveler_id where t.group_id=${travelerGroups.id} and d.status='expired')`,
              completeProfiles: sql<number>`(select count(*)::int from travelers t where t.group_id=${travelerGroups.id} and t.full_name <> '' and t.date_of_birth is not null and t.nationality is not null and t.passport_last4 is not null and t.passport_country is not null and t.passport_expiry is not null)`,
          })
        : db.select(baseSelection);
    const rows = await query
        .from(travelerGroups)
        .leftJoin(leads, eq(leads.id, travelerGroups.leadId))
        .orderBy(asc(travelerGroups.name));
    return Response.json(rows);
}

export async function POST(request: Request) {
    if (!(await canAccess(PERMISSIONS.customersWrite)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, createTravelerGroupSchema);
    if (!parsed.ok) return parsed.response;
    const { name, customerEmail, primaryName, leadId, emergencyContact, phone } = parsed.data;
    const result = await db.transaction(async (tx) => {
        const [group] = await tx
            .insert(travelerGroups)
            .values({
                name: name.slice(0, 180),
                customerEmail: customerEmail.slice(0, 254),
                leadId: leadId ?? null,
                emergencyContact,
            })
            .returning();
        await tx.insert(travelers).values({
            groupId: group.id,
            fullName: primaryName.slice(0, 160),
            email: customerEmail,
            phone: phone || null,
            relationship: "primary",
            isPrimary: true,
        });
        return group;
    });
    return Response.json(result, { status: 201 });
}
