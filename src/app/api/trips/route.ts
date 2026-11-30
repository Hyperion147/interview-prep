import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import { tripWorkflow } from "@/db/schema/trip-workflow";
import { authorizeStaff, type StaffIdentity } from "@/lib/auth/authorization";
import { getCustomerIdentity, ownsCustomerEmail } from "@/lib/auth/customer-ownership";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { parseJson } from "@/lib/validation/http";
import { tripCommandSchema } from "@/lib/validation/trips";
import { nextLeadState } from "@/lib/domain/lead-policy";

export async function POST(request: Request) {
    const parsed = await parseJson(request, tripCommandSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const { id, action } = body;
    if (action === "pay")
        return Response.json(
            { error: "Payment cannot be recorded without verified financial evidence.", code: "FINANCIAL_VERIFICATION_REQUIRED" },
            { status: 409 },
        );
    let customerEmail: string | undefined;
    let staffActor: StaffIdentity | undefined;
    if (action === "accept") {
        const customer = await getCustomerIdentity();
        customerEmail = customer?.verifiedEmail;
        if (!customer)
            return Response.json(
                { error: "Sign in to accept this proposal." },
                { status: 401 },
            );
    } else {
        const authorization = await authorizeStaff(PERMISSIONS.tripsWrite);
        if (!authorization.allowed) return Response.json({ error: "Forbidden." }, { status: 403 });
        staffActor = authorization.identity;
    }

    try {
        const changed = await db.transaction(async (tx) => {
            const [lead] = await tx
                .select()
                .from(leads)
                .where(eq(leads.id, id))
                .for("update");
            if (!lead || lead.status === "lost") return false;
            const [trip] = await tx
                .select()
                .from(tripWorkflow)
                .where(eq(tripWorkflow.leadId, id));
            if (action === "propose") {
                const itinerary =
                    typeof body.itinerary === "string"
                        ? body.itinerary.trim()
                        : "";
                const total = Number(body.total);
                const dueAt = new Date(body.dueAt);
                if (
                    trip ||
                    !itinerary ||
                    itinerary.length > 6000 ||
                    !Number.isSafeInteger(total) ||
                    total < 1 ||
                    total > 1_000_000_000 ||
                    !(dueAt.getTime() > Date.now()) ||
                    nextLeadState(lead.status, "proposal_created") !== "proposal_sent" ||
                    !lead.email.trim()
                )
                    return false;
                const [reminder] = await tx
                    .insert(followUps)
                    .values({
                        leadId: id,
                        title: "Follow up on proposal",
                        scheduledAt: new Date(Date.now() + 2 * 86400000),
                        channel: "email",
                    })
                    .returning({ id: followUps.id });
                await tx.insert(tripWorkflow).values({
                    leadId: id,
                    customerEmail: lead.email.trim().toLowerCase(),
                    itinerary,
                    total,
                    dueAt,
                    stage: "proposed",
                    reminderId: reminder.id,
                });
                await tx
                    .update(leads)
                    .set({
                        status: "proposal_sent",
                        estimatedValue: String(total),
                        nextFollowUpAt: new Date(Date.now() + 2 * 86400000),
                        version: sql`${leads.version} + 1`,
                        updatedAt: new Date(),
                    })
                    .where(eq(leads.id, id));
                await tx.insert(domainAuditEvents).values({
                    entityType: "lead", entityId: id, command: "proposal_created",
                    previousState: { status: lead.status, version: lead.version }, newState: { status: "proposal_sent", version: lead.version + 1 },
                    actorAuthUserId: staffActor?.authUserId, actorRole: staffActor?.role ?? "system",
                });
                return true;
            }
            if (!trip) return false;
            let stage: typeof trip.stage;
            let task: { title: string; scheduledAt: Date } | undefined;
            if (
                action === "accept" &&
                trip.stage === "proposed" &&
                customerEmail &&
                ownsCustomerEmail(
                    { authUserId: "verified-session", verifiedEmail: customerEmail },
                    trip.customerEmail,
                )
            ) {
                stage = "accepted";
                task = {
                    title: "Confirm suppliers and book accepted trip",
                    scheduledAt: new Date(),
                };
            } else if (
                action === "book" &&
                trip.stage === "accepted" &&
                nextLeadState(lead.status, "booking_confirmed") === "won"
            ) {
                stage = "booked";
                task = {
                    title: "Follow up on trip payment",
                    scheduledAt: new Date(
                        Math.max(
                            Date.now(),
                            trip.dueAt.getTime() - 7 * 86400000,
                        ),
                    ),
                };
                await tx
                    .update(leads)
                    .set({ status: "won", nextFollowUpAt: null, version: sql`${leads.version} + 1`, updatedAt: new Date() })
                    .where(eq(leads.id, id));
                await tx.insert(domainAuditEvents).values({
                    entityType: "lead", entityId: id, command: "booking_confirmed",
                    previousState: { status: lead.status, version: lead.version }, newState: { status: "won", version: lead.version + 1 },
                    actorAuthUserId: staffActor?.authUserId, actorRole: staffActor?.role ?? "system",
                });
                await tx
                    .update(followUps)
                    .set({
                        status: "cancelled",
                        outcome: "Superseded by confirmed booking",
                        version: sql`${followUps.version} + 1`,
                        updatedAt: new Date(),
                    })
                    .where(
                        and(
                            eq(followUps.leadId, id),
                            eq(followUps.status, "scheduled"),
                            ne(followUps.id, trip.reminderId ?? id),
                        ),
                    );
            } else {
                return false;
            }
            if (trip.reminderId)
                await tx
                    .update(followUps)
                    .set({
                        status: "completed",
                        outcome: "Trip workflow advanced",
                        completedAt: new Date(),
                        version: sql`${followUps.version} + 1`,
                        updatedAt: new Date(),
                    })
                    .where(
                        and(
                            eq(followUps.id, trip.reminderId),
                            inArray(followUps.status, ["scheduled", "missed"]),
                        ),
                    );
            const [reminder] = task
                ? await tx
                      .insert(followUps)
                      .values({
                          ...task,
                          leadId: id,
                          channel: "email",
                      })
                      .returning({ id: followUps.id })
                : [];
            await tx
                .update(tripWorkflow)
                .set({ stage, reminderId: reminder?.id ?? null })
                .where(eq(tripWorkflow.leadId, id));
            return true;
        });
        return changed
            ? Response.json({ ok: true })
            : Response.json(
                  {
                      error: "Check the lead, quote details, or current trip stage.",
                  },
                  { status: 409 },
              );
    } catch {
        return Response.json(
            { error: "Could not update the trip." },
            { status: 500 },
        );
    }
}
