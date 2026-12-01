import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { domainAuditEvents } from "@/db/schema/audit";
import { travelPackages } from "@/db/schema/packages";
import type {
    CreatePackageInput,
    PackageCommandInput,
    UpdatePackageInput,
} from "@/lib/validation/packages";
import { DomainCommandError } from "./errors";
import type { CommandContext } from "./types";

function insertValues(input: CreatePackageInput) {
    return {
        ...input,
        locationLabel: input.locationLabel ?? `${input.city}, ${input.state}`,
        price: String(input.price),
        rating: String(input.rating),
        status: "draft" as const,
    };
}

export async function createPackage(
    input: CreatePackageInput,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        const [created] = await tx
            .insert(travelPackages)
            .values(insertValues(input))
            .returning();
        await tx.insert(domainAuditEvents).values({
            entityType: "package",
            entityId: created.id,
            command: "create_draft",
            previousState: {},
            newState: { status: created.status, version: created.version },
            actorAuthUserId: context.actor.authUserId,
            actorRole: context.actor.role,
            correlationId: context.correlationId,
        });
        return created;
    });
}

export async function editPackage(
    id: string,
    input: UpdatePackageInput,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        const [current] = await tx
            .select()
            .from(travelPackages)
            .where(eq(travelPackages.id, id))
            .for("update");
        if (!current)
            throw new DomainCommandError("Package not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError(
                "This package changed. Reload and try again.",
                "STALE_VERSION",
                409,
            );
        if (current.status === "retired")
            throw new DomainCommandError(
                "Restore this package before editing it.",
                "CONFLICT",
                409,
            );
        const { expectedVersion, price, rating, ...editable } = input;
        const [updated] = await tx
            .update(travelPackages)
            .set({
                ...editable,
                ...(price !== undefined ? { price: String(price) } : {}),
                ...(rating !== undefined ? { rating: String(rating) } : {}),
                version: sql`${travelPackages.version} + 1`,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(travelPackages.id, id),
                    eq(travelPackages.version, expectedVersion),
                ),
            )
            .returning();
        if (!updated)
            throw new DomainCommandError(
                "This package changed. Reload and try again.",
                "STALE_VERSION",
                409,
            );
        await tx.insert(domainAuditEvents).values({
            entityType: "package",
            entityId: id,
            command: "edit",
            previousState: { status: current.status, version: current.version },
            newState: { status: updated.status, version: updated.version },
            actorAuthUserId: context.actor.authUserId,
            actorRole: context.actor.role,
            correlationId: context.correlationId,
        });
        return updated;
    });
}

const transitions = {
    publish: { draft: "active", inactive: "active" },
    unpublish: { active: "inactive" },
    retire: {
        draft: "retired",
        active: "retired",
        inactive: "retired",
    },
    restore: { retired: "draft" },
} as const;

export async function executePackageCommand(
    id: string,
    input: PackageCommandInput,
    context: CommandContext,
) {
    return db.transaction(async (tx) => {
        const [current] = await tx
            .select()
            .from(travelPackages)
            .where(eq(travelPackages.id, id))
            .for("update");
        if (!current)
            throw new DomainCommandError("Package not found", "NOT_FOUND", 404);
        if (current.version !== input.expectedVersion)
            throw new DomainCommandError(
                "This package changed. Reload and try again.",
                "STALE_VERSION",
                409,
            );
        const next = (transitions[input.command] as Record<string, string>)[
            current.status
        ] as typeof current.status | undefined;
        if (!next)
            throw new DomainCommandError(
                `Cannot ${input.command} a ${current.status} package.`,
                "CONFLICT",
                409,
            );
        const now = new Date();
        const [updated] = await tx
            .update(travelPackages)
            .set({
                status: next,
                version: sql`${travelPackages.version} + 1`,
                updatedAt: now,
                ...(input.command === "retire"
                    ? { retiredAt: now, retirementReason: input.reason }
                    : {}),
                ...(input.command === "restore"
                    ? { retiredAt: null, retirementReason: null }
                    : {}),
            })
            .where(
                and(
                    eq(travelPackages.id, id),
                    eq(travelPackages.version, input.expectedVersion),
                ),
            )
            .returning();
        if (!updated)
            throw new DomainCommandError(
                "This package changed. Reload and try again.",
                "STALE_VERSION",
                409,
            );
        await tx.insert(domainAuditEvents).values({
            entityType: "package",
            entityId: id,
            command: input.command,
            previousState: { status: current.status, version: current.version },
            newState: { status: updated.status, version: updated.version },
            actorAuthUserId: context.actor.authUserId,
            actorRole: context.actor.role,
            reason: "reason" in input ? input.reason : null,
            correlationId: context.correlationId,
        });
        return updated;
    });
}
