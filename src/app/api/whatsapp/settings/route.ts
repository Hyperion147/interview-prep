import { eq } from "drizzle-orm";
import { db } from "@/db";
import { crmAutomationSettings } from "@/db/schema/whatsapp";
import { canAccess } from "@/lib/auth/authorization";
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
    if (!(await canAccess(PERMISSIONS.whatsappSettingsManage)))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, whatsappSettingsSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const [settings] = await db
        .insert(crmAutomationSettings)
        .values({ id: "default", whatsappAutoReplyEnabled: body.enabled })
        .onConflictDoUpdate({
            target: crmAutomationSettings.id,
            set: {
                whatsappAutoReplyEnabled: body.enabled,
                updatedAt: new Date(),
            },
        })
        .returning();
    return Response.json(settings);
}
