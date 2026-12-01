import { sql } from "drizzle-orm";
import { boolean, index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const customerStatusEnum = pgEnum("customer_status", ["active", "archived"]);
export const customerCreationSourceEnum = pgEnum("customer_creation_source", ["staff", "enquiry", "registration", "migration"]);
export const contactPointTypeEnum = pgEnum("customer_contact_type", ["email", "phone"]);
export const contactPointStatusEnum = pgEnum("customer_contact_status", ["active", "retired"]);
export const contactVerificationStatusEnum = pgEnum("contact_verification_status", ["unverified", "verified"]);
export const contactVerificationSourceEnum = pgEnum("contact_verification_source", ["observed", "user_supplied", "provider", "staff", "auth_claim"]);
export const customerIdentityProviderEnum = pgEnum("customer_identity_provider", ["supabase"]);
export const customerIdentityLinkStatusEnum = pgEnum("customer_identity_link_status", ["active", "revoked"]);

export const customers = pgTable("customers", {
    id: uuid("id").defaultRandom().primaryKey(),
    displayName: varchar("display_name", { length: 160 }).notNull(),
    status: customerStatusEnum("status").default("active").notNull(),
    creationSource: customerCreationSourceEnum("creation_source").notNull(),
    version: integer("version").default(1).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    archiveReason: text("archive_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [index("customers_status_idx").on(table.status), index("customers_created_at_idx").on(table.createdAt)]).enableRLS();

export const customerContactPoints = pgTable("customer_contact_points", {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    type: contactPointTypeEnum("type").notNull(),
    normalizedValue: varchar("normalized_value", { length: 320 }).notNull(),
    displayValue: varchar("display_value", { length: 320 }).notNull(),
    status: contactPointStatusEnum("status").default("active").notNull(),
    verificationStatus: contactVerificationStatusEnum("verification_status").default("unverified").notNull(),
    verificationSource: contactVerificationSourceEnum("verification_source").notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    isPrimary: boolean("is_primary").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
    index("customer_contacts_customer_idx").on(table.customerId, table.status),
    index("customer_contacts_lookup_idx").on(table.type, table.normalizedValue, table.status),
    uniqueIndex("customer_contacts_value_per_customer_uq").on(table.customerId, table.type, table.normalizedValue),
    uniqueIndex("customer_contacts_one_primary_uq").on(table.customerId, table.type).where(sql`${table.status} = 'active' and ${table.isPrimary} = true`),
]).enableRLS();

export const customerAuthIdentities = pgTable("customer_auth_identities", {
    id: uuid("id").defaultRandom().primaryKey(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
    provider: customerIdentityProviderEnum("provider").default("supabase").notNull(),
    providerSubject: varchar("provider_subject", { length: 160 }).notNull(),
    status: customerIdentityLinkStatusEnum("status").default("active").notNull(),
    verificationSource: contactVerificationSourceEnum("verification_source").notNull(),
    linkedByAuthUserId: uuid("linked_by_auth_user_id"),
    linkedAt: timestamp("linked_at", { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revocationReason: text("revocation_reason"),
}, (table) => [
    index("customer_auth_customer_idx").on(table.customerId, table.status),
    uniqueIndex("customer_auth_active_subject_uq").on(table.provider, table.providerSubject).where(sql`${table.status} = 'active'`),
]).enableRLS();

export type CustomerRow = typeof customers.$inferSelect;
export type CustomerContactPointRow = typeof customerContactPoints.$inferSelect;
