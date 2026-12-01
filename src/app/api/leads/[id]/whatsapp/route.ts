import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { leads } from "@/db/schema/leads";
import { leadAutomation, whatsappMessages } from "@/db/schema/whatsapp";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import {
    sendWhatsAppTemplate,
    sendWhatsAppText,
    whatsappConfigured,
} from "@/lib/whatsapp/cloud-api";
import { outboundWhatsappSchema } from "@/lib/validation/communications";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
    if (!(await canAccess(PERMISSIONS.conversationsRead)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [messages, [automation]] = await Promise.all([
        db
            .select()
            .from(whatsappMessages)
            .where(eq(whatsappMessages.leadId, id))
            .orderBy(asc(whatsappMessages.createdAt))
            .limit(100),
        db
            .select()
            .from(leadAutomation)
            .where(eq(leadAutomation.leadId, id))
            .limit(1),
    ]);
    return Response.json({
        configured: whatsappConfigured(),
        messages,
        automation: automation ?? null,
    });
}

export async function POST(request: Request, context: Context) {
    const authorization = await authorizeStaff(PERMISSIONS.conversationsWrite);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsedParams = parseValue(await context.params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, outboundWhatsappSchema);
    if (!parsed.ok) return parsed.response;
    const { message = "", templateName = "", language } = parsed.data;
    const [lead] = await db
        .select()
        .from(leads)
        .where(eq(leads.id, id))
        .limit(1);
    if (!lead)
        return Response.json({ error: "Lead not found" }, { status: 404 });
    const phone = lead.phone.replace(/\D/g, "");
    if (!/^\d{7,15}$/.test(phone))
        return Response.json(
            { error: "Lead phone number is invalid" },
            { status: 400 },
        );
    try {
        const providerId = templateName
            ? await sendWhatsAppTemplate(
                  phone,
                  templateName,
                  language,
              )
            : await sendWhatsAppText(phone, message);
        const now = new Date();
        const [saved] = await db.transaction(async (tx) => {
            const result = await tx
                .insert(whatsappMessages)
                .values({
                    id: providerId,
                    leadId: id,
                    direction: "outbound",
                    status: "queued",
                    body: templateName
                        ? `[Template: ${templateName}]`
                        : message,
                    providerTimestamp: now,
                    sentByAuthUserId: authorization.identity.authUserId,
                })
                .returning();
            await tx
                .insert(leadAutomation)
                .values({
                    leadId: id,
                    lastOutboundAt: now,
                })
                .onConflictDoUpdate({
                    target: leadAutomation.leadId,
                    set: {
                        lastOutboundAt: now,
                        version: sql`${leadAutomation.version} + 1`,
                        updatedAt: now,
                    },
                });
            return result;
        });
        return Response.json(saved, { status: 201 });
    } catch (error) {
        const failure = error instanceof Error ? error.message : "Unable to send WhatsApp message";
        await db.insert(whatsappMessages).values({
            id: `failed:${crypto.randomUUID()}`,
            leadId: id,
            direction: "outbound",
            status: "failed",
            body: templateName ? `[Template: ${templateName}]` : message,
            error: failure.slice(0, 1000),
            sentByAuthUserId: authorization.identity.authUserId,
        });
        return Response.json(
            {
                error: failure,
            },
            { status: 502 },
        );
    }
}
