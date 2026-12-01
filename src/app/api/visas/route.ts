import { desc } from "drizzle-orm";
import { db } from "@/db";
import { visaApplications } from "@/db/schema/visas";
import { canAccess } from "@/lib/auth/authorization";
import { parseJson } from "@/lib/validation/http";
import { createVisaSchema } from "@/lib/validation/visas";

export async function GET() {
    if (!(await canAccess("visas:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    return Response.json(
        await db
            .select()
            .from(visaApplications)
            .orderBy(desc(visaApplications.createdAt)),
    );
}

export async function POST(request: Request) {
    if (!(await canAccess("visas:manage")))
        return Response.json({ error: "Forbidden" }, { status: 403 });
    const parsed = await parseJson(request, createVisaSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const [created] = await db
        .insert(visaApplications)
        .values({
            ...body,
            applicationValue: String(body.applicationValue),
            submittedAt: body.submittedAt ? new Date(body.submittedAt) : null,
        })
        .returning();
    return Response.json(created, { status: 201 });
}
