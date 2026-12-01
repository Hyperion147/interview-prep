import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { crmAutomationSettings } from "@/db/schema/whatsapp";
import { authorizeStaff, canAccess } from "@/lib/auth/authorization";
import { domainAuditEvents } from "@/db/schema/audit";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { whatsappSettingsSchema } from "@/lib/validation/communications";
import { parseJson } from "@/lib/validation/http";

async function currentSettings() {
    const [settings] = await db
        .insert(crmAutomationSettings)
        .values({ id: "default" })
        .onConflictDoNothing()
        .returning();
    if (settings) return settings;
    return (
        await db
            .select()
            .from(crmAutomationSettings)
            .where(eq(crmAutomationSettings.id, "default"))
            .limit(1)
    )[0];
}

export async function GET() {
    if (!(await canAccess(PERMISSIONS.whatsappSettingsManage)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    return Response.json(await currentSettings());
}

export async function PATCH(request: Request) {
    const authorization = await authorizeStaff(PERMISSIONS.whatsappSettingsManage);
    if (!authorization.allowed)
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, whatsappSettingsSchema);
    if (!parsed.ok) return parsed.response;
    const saved = await db.transaction(async (tx) => {
        await tx.insert(crmAutomationSettings).values({ id: "default" }).onConflictDoNothing();
        const [current] = await tx.select().from(crmAutomationSettings).where(eq(crmAutomationSettings.id, "default")).for("update");
        if (current.version !== parsed.data.expectedVersion) return null;
        const [settings] = await tx.update(crmAutomationSettings).set({
            whatsappAutoReplyEnabled: parsed.data.enabled,
            version: sql`${crmAutomationSettings.version} + 1`,
            updatedAt: new Date(),
        }).where(and(
            eq(crmAutomationSettings.id, "default"),
            eq(crmAutomationSettings.version, parsed.data.expectedVersion),
        )).returning();
        if (!settings) return null;
        await tx.insert(domainAuditEvents).values({
            entityType: "messaging_policy",
            entityId: "00000000-0000-4000-8000-000000000001",
            command: settings.whatsappAutoReplyEnabled ? "enable_auto_reply" : "disable_auto_reply",
            previousState: { enabled: current.whatsappAutoReplyEnabled, version: current.version },
            newState: { enabled: settings.whatsappAutoReplyEnabled, version: settings.version },
            actorAuthUserId: authorization.identity.authUserId,
            actorRole: authorization.identity.role,
            reason: parsed.data.reason,
            correlationId: request.headers.get("x-request-id")?.slice(0, 120),
        });
        return settings;
    });
    return saved
        ? Response.json(saved)
        : Response.json({ error: "Messaging policy changed. Reload and try again." }, { status: 409 });
}
