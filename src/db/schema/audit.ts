import { index, jsonb, pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const domainAuditEvents = pgTable(
    "domain_audit_events",
    {
        id: uuid("id").defaultRandom().primaryKey(),
        entityType: varchar("entity_type", { length: 60 }).notNull(),
        entityId: uuid("entity_id").notNull(),
        command: varchar("command", { length: 100 }).notNull(),
        previousState: jsonb("previous_state").$type<Record<string, unknown>>().notNull(),
        newState: jsonb("new_state").$type<Record<string, unknown>>().notNull(),
        actorAuthUserId: uuid("actor_auth_user_id"),
        actorRole: varchar("actor_role", { length: 30 }).notNull(),
        reason: text("reason"),
        correlationId: varchar("correlation_id", { length: 120 }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => [
        index("domain_audit_entity_idx").on(table.entityType, table.entityId, table.createdAt),
        index("domain_audit_actor_idx").on(table.actorAuthUserId, table.createdAt),
    ],
).enableRLS();
