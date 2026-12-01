import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { customerContactPoints } from "@/db/schema/customers";
import { ContactNormalizationError, normalizeContactPoint, type ContactType } from "./normalization";

export type IdentityResolution =
    | { outcome: "exact"; customerId: string; evidence: ContactType[] }
    | { outcome: "multiple"; customerIds: string[] }
    | { outcome: "conflict"; customerIds: string[] }
    | { outcome: "none" }
    | { outcome: "insufficient"; reasons: string[] };

export type ContactEvidence = { type: ContactType; value: string };

export async function findCustomerCandidates(evidence: ContactEvidence[]) {
    const valid: ReturnType<typeof normalizeContactPoint>[] = [];
    const reasons: string[] = [];
    for (const item of evidence) {
        try { valid.push(normalizeContactPoint(item.type, item.value)); }
        catch (error) { reasons.push(error instanceof ContactNormalizationError ? error.reason : "invalid"); }
    }
    if (!valid.length) return { valid, reasons, matches: [] as { customerId: string; type: ContactType }[] };
    const rows = await db.select({ customerId: customerContactPoints.customerId, type: customerContactPoints.type })
        .from(customerContactPoints)
        .where(and(
            eq(customerContactPoints.status, "active"),
            inArray(customerContactPoints.normalizedValue, valid.map((item) => item.normalizedValue)),
        ));
    return { valid, reasons, matches: rows };
}

export async function resolveCustomerIdentity(evidence: ContactEvidence[]): Promise<IdentityResolution> {
    const { valid, reasons, matches } = await findCustomerCandidates(evidence);
    if (!valid.length) return { outcome: "insufficient", reasons };
    if (!matches.length) return { outcome: "none" };
    const byType = new Map<ContactType, Set<string>>();
    for (const match of matches) {
        const set = byType.get(match.type) ?? new Set<string>();
        set.add(match.customerId);
        byType.set(match.type, set);
    }
    const all = [...new Set(matches.map((match) => match.customerId))];
    if (all.length === 1) return { outcome: "exact", customerId: all[0], evidence: [...byType.keys()] };
    if (byType.size > 1) {
        const intersection = [...(byType.values().next().value ?? new Set<string>())]
            .filter((id) => [...byType.values()].every((set) => set.has(id)));
        if (intersection.length === 1) return { outcome: "exact", customerId: intersection[0], evidence: [...byType.keys()] };
        if (intersection.length === 0) return { outcome: "conflict", customerIds: all.sort() };
    }
    return { outcome: "multiple", customerIds: all.sort() };
}
