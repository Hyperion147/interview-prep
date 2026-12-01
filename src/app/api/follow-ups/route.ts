import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import { authorizeStaff } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { createFollowUpSchema } from "@/lib/validation/follow-ups";
import { parseJson } from "@/lib/validation/http";
import { scheduleFollowUp } from "@/lib/domain/follow-ups";
import { domainErrorResponse } from "@/lib/domain/errors";

export async function GET() {
    const authorization = await authorizeStaff(PERMISSIONS.followUpsManage);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        const rows = await db
            .select({
                id: followUps.id,
                version: followUps.version,
                leadId: followUps.leadId,
                leadName: leads.fullName,
                leadEmail: leads.email,
                title: followUps.title,
                scheduledAt: followUps.scheduledAt,
                status: followUps.status,
                channel: followUps.channel,
                priority: followUps.priority,
                category: followUps.category,
                notes: followUps.notes,
                outcome: followUps.outcome,
                completedAt: followUps.completedAt,
                createdAt: followUps.createdAt,
                updatedAt: followUps.updatedAt,
            })
            .from(followUps)
            .leftJoin(leads, eq(followUps.leadId, leads.id))
            .orderBy(asc(followUps.scheduledAt));
        return Response.json(rows);
    } catch (error) {
        console.error("GET follow-ups failed", error);
        return Response.json(
            { error: "Unable to load follow-ups" },
            { status: 500 },
        );
    }
}
export async function POST(request: Request) {
    const authorization = await authorizeStaff(PERMISSIONS.followUpsManage);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    try {
        const parsed = await parseJson(request, createFollowUpSchema);
        if (!parsed.ok) return parsed.response;
        const body = parsed.data;
        const created = await scheduleFollowUp(
            { ...body, scheduledAt: new Date(body.scheduledAt) },
            { actor: authorization.identity, correlationId: request.headers.get("x-request-id")?.slice(0, 120) },
        );
        return Response.json(created, { status: 201 });
    } catch (error) {
        try { return domainErrorResponse(error); }
        catch {
            console.error("POST follow-up failed", error);
            return Response.json({ error: "Unable to create follow-up", code: "INTERNAL_ERROR" }, { status: 500 });
        }
    }
}
