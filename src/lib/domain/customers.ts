import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { customerAuthIdentities, customerContactPoints, customers } from "@/db/schema/customers";
import { normalizeContactPoint, type ContactType } from "@/lib/customer-identity/normalization";
import { DomainCommandError } from "./errors";
import type { CommandContext } from "./types";

type ContactInput = { type: ContactType; value: string; source: "observed" | "user_supplied" | "provider" | "staff" | "auth_claim"; primary?: boolean };

export async function createCustomer(input: { displayName: string; creationSource: "staff" | "enquiry" | "registration" | "migration"; contacts?: ContactInput[] }, context: CommandContext) {
    const displayName = input.displayName.trim();
    if (!displayName) throw new DomainCommandError("Customer display name is required", "BUSINESS_RULE_VIOLATION", 422);
    const normalized = (input.contacts ?? []).map((contact) => ({ ...normalizeContactPoint(contact.type, contact.value), source: contact.source, primary: contact.primary ?? false }));
    for (const type of ["email", "phone"] as const) {
        if (normalized.filter((contact) => contact.type === type && contact.primary).length > 1)
            throw new DomainCommandError(`Only one primary ${type} is allowed`, "BUSINESS_RULE_VIOLATION", 422);
        const values = normalized.filter((contact) => contact.type === type).map((contact) => contact.normalizedValue);
        if (new Set(values).size !== values.length)
            throw new DomainCommandError(`Duplicate ${type} contact`, "BUSINESS_RULE_VIOLATION", 422);
    }
    return db.transaction(async (tx) => {
        const [created] = await tx.insert(customers).values({ displayName, creationSource: input.creationSource }).returning();
        if (normalized.length) await tx.insert(customerContactPoints).values(normalized.map((contact) => ({
            customerId: created.id, type: contact.type, normalizedValue: contact.normalizedValue, displayValue: contact.displayValue,
            verificationStatus: "unverified" as const, verificationSource: contact.source, isPrimary: contact.primary,
        })));
        await tx.insert(domainAuditEvents).values({ entityType: "customer", entityId: created.id, command: "create", previousState: {}, newState: { status: created.status, contactCount: normalized.length, version: created.version }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, correlationId: context.correlationId });
        return created;
    });
}

export async function attachContactPoint(customerId: string, input: ContactInput, context: CommandContext) {
    const normalized = normalizeContactPoint(input.type, input.value);
    return db.transaction(async (tx) => {
        const [customer] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).for("update");
        if (!customer) throw new DomainCommandError("Customer not found", "NOT_FOUND", 404);
        const [contact] = await tx.insert(customerContactPoints).values({ customerId, type: input.type, normalizedValue: normalized.normalizedValue, displayValue: normalized.displayValue, verificationSource: input.source, isPrimary: input.primary ?? false }).onConflictDoNothing().returning();
        if (!contact) throw new DomainCommandError("This contact point is already attached to the customer", "CONFLICT", 409);
        await tx.insert(domainAuditEvents).values({ entityType: "customer", entityId: customerId, command: "attach_contact", previousState: {}, newState: { contactPointId: contact.id, type: contact.type }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, correlationId: context.correlationId });
        return contact;
    });
}

export async function linkCustomerAuthIdentity(customerId: string, input: { authUserId: string; source: "provider" | "staff" | "auth_claim"; reason: string }, context: CommandContext) {
    try {
        return await db.transaction(async (tx) => {
            const [customer] = await tx.select({ id: customers.id }).from(customers).where(eq(customers.id, customerId)).for("update");
            if (!customer) throw new DomainCommandError("Customer not found", "NOT_FOUND", 404);
            const [existing] = await tx.select().from(customerAuthIdentities).where(and(eq(customerAuthIdentities.provider, "supabase"), eq(customerAuthIdentities.providerSubject, input.authUserId), eq(customerAuthIdentities.status, "active"))).for("update");
            if (existing && existing.customerId !== customerId) throw new DomainCommandError("Authentication identity is already linked to another customer", "CONFLICT", 409);
            if (existing) return existing;
            const [link] = await tx.insert(customerAuthIdentities).values({ customerId, provider: "supabase", providerSubject: input.authUserId, verificationSource: input.source, linkedByAuthUserId: context.actor.authUserId }).returning();
            await tx.insert(domainAuditEvents).values({ entityType: "customer", entityId: customerId, command: "link_auth_identity", previousState: {}, newState: { identityLinkId: link.id, provider: link.provider }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason: input.reason, correlationId: context.correlationId });
            return link;
        });
    } catch (error) {
        if ((error as { code?: string }).code === "23505") throw new DomainCommandError("Authentication identity is already linked", "CONFLICT", 409);
        throw error;
    }
}

export async function resolveCustomerByAuthIdentity(authUserId: string) {
    const rows = await db.select({ customerId: customerAuthIdentities.customerId }).from(customerAuthIdentities).where(and(eq(customerAuthIdentities.provider, "supabase"), eq(customerAuthIdentities.providerSubject, authUserId), eq(customerAuthIdentities.status, "active"))).limit(2);
    if (rows.length !== 1) return null;
    return rows[0].customerId;
}

export async function revokeCustomerAuthIdentity(customerId: string, linkId: string, reason: string, context: CommandContext) {
    return db.transaction(async (tx) => {
        const [link] = await tx.select().from(customerAuthIdentities).where(and(eq(customerAuthIdentities.id, linkId), eq(customerAuthIdentities.customerId, customerId))).for("update");
        if (!link) throw new DomainCommandError("Authentication identity link not found", "NOT_FOUND", 404);
        if (link.status !== "active") throw new DomainCommandError("Authentication identity link is already revoked", "CONFLICT", 409);
        const [revoked] = await tx.update(customerAuthIdentities).set({ status: "revoked", revokedAt: new Date(), revocationReason: reason }).where(and(eq(customerAuthIdentities.id, linkId), eq(customerAuthIdentities.status, "active"))).returning();
        if (!revoked) throw new DomainCommandError("Authentication identity link changed", "CONFLICT", 409);
        await tx.insert(domainAuditEvents).values({ entityType: "customer", entityId: customerId, command: "unlink_auth_identity", previousState: { identityLinkId: link.id, status: link.status }, newState: { identityLinkId: link.id, status: revoked.status }, actorAuthUserId: context.actor.authUserId, actorRole: context.actor.role, reason, correlationId: context.correlationId });
        return revoked;
    });
}
