import { eq } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema/auth";
import { requireAdmin } from "@/lib/auth/authorization";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeAgentPermissions } from "@/lib/auth/permissions";
import { updateAgentSchema } from "@/lib/validation/agents";
import { routeIdSchema } from "@/lib/validation/common";
import { parseJson, parseValue } from "@/lib/validation/http";

export async function PATCH(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await requireAdmin()))
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const parsed = await parseJson(request, updateAgentSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const [updated] = await db
        .update(agents)
        .set({
            ...body,
            ...(body.phone !== undefined ? { phone: body.phone || null } : {}),
            ...(body.permissions !== undefined ? { permissions: sanitizeAgentPermissions(body.permissions) } : {}),
            updatedAt: new Date(),
        })
        .where(eq(agents.id, id))
        .returning();
    return updated
        ? Response.json(updated)
        : Response.json({ error: "Agent not found" }, { status: 404 });
}

export async function DELETE(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    if (!(await requireAdmin()))
        return Response.json(
            { error: "Admin access required" },
            { status: 403 },
        );
    const parsedParams = parseValue(await params, routeIdSchema);
    if (!parsedParams.ok) return parsedParams.response;
    const { id } = parsedParams.data;
    const [agent] = await db
        .select()
        .from(agents)
        .where(eq(agents.id, id))
        .limit(1);
    if (!agent)
        return Response.json({ error: "Agent not found" }, { status: 404 });
    if (agent.authUserId) {
        const { error } = await createAdminClient().auth.admin.deleteUser(
            agent.authUserId,
        );
        if (error)
            return Response.json({ error: error.message }, { status: 400 });
    }
    await db.delete(agents).where(eq(agents.id, id));
    return Response.json({ id });
}
