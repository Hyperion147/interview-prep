import { and, eq, sql } from "drizzle-orm";
import { after } from "next/server";
import { db } from "@/db";
import { followUps } from "@/db/schema/follow-ups";
import { leads } from "@/db/schema/leads";
import {
    crmAutomationSettings,
    leadAutomation,
    whatsappEvents,
    whatsappMessages,
} from "@/db/schema/whatsapp";
import { captureEnquiry } from "@/lib/crm/intake";
import { generateLeadInsight } from "@/lib/crm/lead-ai";
import { sendWhatsAppText } from "@/lib/whatsapp/cloud-api";
import {
    canAdvanceDeliveryStatus,
    deliveryStatusOrder,
    extractWhatsAppBody,
    needsImmediateHandoff,
    verifyWebhookSignature,
    type IncomingWhatsAppMessage,
} from "@/lib/whatsapp/webhook-logic";
import { whatsappWebhookSchema } from "@/lib/validation/webhooks";
import { recordInboundConversation } from "@/lib/domain/conversations";
import { domainAuditEvents } from "@/db/schema/audit";

type Status = {
    id?: string;
    status?: string;
    timestamp?: string;
    errors?: Array<{ title?: string; message?: string }>;
};
type Payload = {
    entry?: Array<{
        changes?: Array<{
            value?: {
                metadata?: { phone_number_id?: string };
                contacts?: Array<{
                    profile?: { name?: string };
                    wa_id?: string;
                }>;
                messages?: IncomingWhatsAppMessage[];
                statuses?: Status[];
            };
        }>;
    }>;
};

export function GET(request: Request) {
    const params = new URL(request.url).searchParams;
    const token = process.env.WHATSAPP_VERIFY_TOKEN;
    return token &&
        params.get("hub.mode") === "subscribe" &&
        params.get("hub.verify_token") === token
        ? new Response(params.get("hub.challenge"))
        : new Response(null, { status: 403 });
}

async function flagForHandoff(
    leadId: string,
    messageId: string,
    body: string,
    title: string,
) {
    const now = new Date();
    await db.transaction(async (tx) => {
        const [lead] = await tx.select({ status: leads.status }).from(leads).where(eq(leads.id, leadId)).for("update");
        const [before] = await tx.select().from(leadAutomation).where(eq(leadAutomation.leadId, leadId)).for("update");
        await tx
            .update(whatsappEvents)
            .set({ status: "needs_review" })
            .where(eq(whatsappEvents.id, messageId));
        await tx
            .insert(leadAutomation)
            .values({
                leadId,
                handoffRequired: true,
                handoffReason: title,
                autoReplyEnabled: false,
                lastInboundAt: now,
            })
            .onConflictDoUpdate({
                target: leadAutomation.leadId,
                set: {
                    handoffRequired: true,
                    handoffReason: title,
                    autoReplyEnabled: false,
                    lastInboundAt: now,
                    version: sql`${leadAutomation.version} + 1`,
                    updatedAt: now,
                },
            });
        const [existingTask] = await tx
            .select({ id: followUps.id })
            .from(followUps)
            .where(
                and(
                    eq(followUps.leadId, leadId),
                    eq(followUps.channel, "whatsapp"),
                    eq(followUps.status, "scheduled"),
                ),
            )
            .limit(1);
        if (!existingTask && lead && !["lost", "won"].includes(lead.status)) {
            const [task] = await tx
                .insert(followUps)
                .values({
                    leadId,
                    title,
                    channel: "whatsapp",
                    priority: "high",
                    scheduledAt: now,
                    notes: body.slice(0, 1500),
                }).returning();
            await tx.insert(domainAuditEvents).values({ entityType: "follow_up", entityId: task.id, command: "schedule_for_handoff", previousState: {}, newState: { status: task.status, version: task.version }, actorRole: "system", reason: title });
        }
        await tx.insert(domainAuditEvents).values({ entityType: "conversation", entityId: leadId, command: "request_handoff", previousState: { handoffRequired: before?.handoffRequired ?? false, version: before?.version ?? 0 }, newState: { handoffRequired: true, version: (before?.version ?? 0) + 1 }, actorRole: "system", reason: title });
    });
}

async function handleMessage(
    message: IncomingWhatsAppMessage,
    contactName?: string,
) {
    if (!/^\d{7,15}$/.test(message.from) || !message.id) return;
    const [alreadyProcessed] = await db
        .select({ id: whatsappMessages.id })
        .from(whatsappMessages)
        .where(eq(whatsappMessages.id, message.id))
        .limit(1);
    if (alreadyProcessed) return;
    const body = extractWhatsAppBody(message);
    const handoff = needsImmediateHandoff(body, message);
    let lead = await captureEnquiry(
        {
            fullName: contactName?.trim().slice(0, 160) || "WhatsApp enquiry",
            email: "",
            phone: message.from,
            destination: "To be confirmed",
            source: "other",
        },
        message.id,
        handoff,
        body,
    );
    if (!lead) {
        const [resumable] = await db
            .select({ lead: leads })
            .from(whatsappEvents)
            .innerJoin(leads, eq(whatsappEvents.leadId, leads.id))
            .where(eq(whatsappEvents.id, message.id))
            .limit(1);
        lead = resumable?.lead;
    }
    if (!lead) return;
    const receivedAt = Number.isFinite(Number(message.timestamp))
        ? new Date(Number(message.timestamp) * 1000)
        : new Date();
    const recorded = await recordInboundConversation({ id: message.id, leadId: lead.id, body: body || `[Unsupported WhatsApp ${message.type ?? "message"}]`, receivedAt, handoff, handoffReason: handoff ? "Message content requires human review" : undefined });
    if (recorded.duplicate) return;
    if (handoff) return;

    const [globalSettings] = await db
        .select()
        .from(crmAutomationSettings)
        .where(eq(crmAutomationSettings.id, "default"))
        .limit(1);
    if (!globalSettings?.whatsappAutoReplyEnabled) {
        await flagForHandoff(
            lead.id,
            message.id,
            body,
            "Reply to WhatsApp enquiry — automation paused",
        );
        return;
    }

    let insight;
    try {
        insight = await generateLeadInsight(lead.id);
    } catch (error) {
        console.error("WhatsApp lead analysis failed", error);
        await flagForHandoff(
            lead.id,
            message.id,
            body,
            "Review WhatsApp enquiry — AI unavailable",
        );
        return;
    }
    if (insight?.handoffRequired) {
        await flagForHandoff(
            lead.id,
            message.id,
            body,
            "Human response required on WhatsApp",
        );
        return;
    }
    const [automation] = await db
        .select()
        .from(leadAutomation)
        .where(eq(leadAutomation.leadId, lead.id))
        .limit(1);
    if (!automation?.autoReplyEnabled || !automation.suggestedReply) return;
    try {
        const providerId = await sendWhatsAppText(
            message.from,
            automation.suggestedReply,
        );
        const now = new Date();
        await db.transaction(async (tx) => {
            await tx
                .insert(whatsappMessages)
                .values({
                    id: providerId,
                    leadId: lead.id,
                    direction: "outbound",
                    status: "queued",
                    body: automation.suggestedReply!,
                    providerTimestamp: now,
                });
            await tx
                .update(whatsappEvents)
                .set({ status: "replied" })
                .where(eq(whatsappEvents.id, message.id));
            await tx
                .update(leadAutomation)
                .set({ lastOutboundAt: now })
                .where(eq(leadAutomation.leadId, lead.id));
        });
    } catch (error) {
        console.error("WhatsApp auto-reply failed", error);
        await flagForHandoff(
            lead.id,
            message.id,
            body,
            "Send WhatsApp reply manually",
        );
    }
}

async function handleStatus(status: Status) {
    if (
        !status.id ||
        !status.status ||
        !deliveryStatusOrder.includes(
            status.status as (typeof deliveryStatusOrder)[number],
        )
    )
        return;
    const next = status.status as (typeof deliveryStatusOrder)[number];
    const [current] = await db
        .select({ status: whatsappMessages.status })
        .from(whatsappMessages)
        .where(eq(whatsappMessages.id, status.id))
        .limit(1);
    if (!current || !canAdvanceDeliveryStatus(current.status, next)) return;
    await db
        .update(whatsappMessages)
        .set({
            status: next,
            error:
                next === "failed"
                    ? status.errors
                          ?.map((error) => error.message ?? error.title)
                          .filter(Boolean)
                          .join("; ")
                          .slice(0, 1000) || "Delivery failed"
                    : null,
            updatedAt: status.timestamp
                ? new Date(Number(status.timestamp) * 1000)
                : new Date(),
        })
        .where(eq(whatsappMessages.id, status.id));
}

export async function POST(request: Request) {
    const secret = process.env.WHATSAPP_APP_SECRET;
    const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!secret || !phoneId) return new Response(null, { status: 503 });
    const raw = Buffer.from(await request.arrayBuffer());
    const signature = request.headers.get("x-hub-signature-256") ?? "";
    if (!verifyWebhookSignature(raw, signature, secret))
        return new Response(null, { status: 403 });
    try {
        const json: unknown = JSON.parse(raw.toString("utf8"));
        const parsed = whatsappWebhookSchema.safeParse(json);
        if (!parsed.success) return new Response("Malformed webhook payload", { status: 400 });
        const payload = parsed.data as Payload;
        after(async () => {
            try {
                for (const entry of payload.entry ?? [])
                    for (const change of entry.changes ?? []) {
                        if (change.value?.metadata?.phone_number_id !== phoneId)
                            continue;
                        for (const status of change.value.statuses ?? [])
                            await handleStatus(status);
                        for (const message of change.value.messages ?? []) {
                            const contactName = change.value.contacts?.find(
                                (contact) => contact.wa_id === message.from,
                            )?.profile?.name;
                            await handleMessage(message, contactName);
                        }
                    }
            } catch (error) {
                console.error("WhatsApp background processing failed", error);
            }
        });
        return new Response("OK");
    } catch (error) {
        console.error("WhatsApp webhook failed", error);
        return new Response(null, { status: 500 });
    }
}
