import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { leads } from "./leads";

export const tripWorkflow = pgTable("trip_workflow", {
    leadId: uuid("lead_id")
        .primaryKey()
        .references(() => leads.id, { onDelete: "cascade" }),
    customerEmail: text("customer_email").notNull(),
    itinerary: text("itinerary").notNull(),
    total: integer("total").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    stage: text("stage", {
        enum: ["proposed", "accepted", "booked", "paid"],
    }).notNull(),
    proposalRevision: integer("proposal_revision").default(1).notNull(),
    acceptedRevision: integer("accepted_revision"),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedByAuthUserId: uuid("accepted_by_auth_user_id"),
    reminderId: uuid("reminder_id"),
    version: integer("version").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();
