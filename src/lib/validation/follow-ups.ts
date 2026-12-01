import { z } from "zod";
import { isoTimestampSchema, requiredString, uuidSchema } from "./common";

const fields = {
    leadId: uuidSchema.nullable(),
    title: requiredString("Title", 200),
    scheduledAt: isoTimestampSchema,
    status: z.enum(["scheduled", "completed", "cancelled", "missed"]),
    channel: z.enum(["call", "email", "whatsapp", "meeting"]),
    priority: z.enum(["low", "medium", "high"]),
    category: z.enum(["sales", "operations"]),
    notes: z.string().trim().max(5000).nullable(),
    outcome: z.string().trim().max(5000).nullable(),
    completedAt: isoTimestampSchema.nullable(),
};
export const createFollowUpSchema = z.object({
    ...fields,
    leadId: fields.leadId.optional().default(null),
    status: z.literal("scheduled").default("scheduled"),
    channel: fields.channel.optional().default("call"),
    priority: fields.priority.optional().default("medium"),
    category: fields.category.optional().default("sales"),
    notes: fields.notes.optional().default(null),
    outcome: fields.outcome.optional().default(null),
    completedAt: fields.completedAt.optional().default(null),
}).strict();
export const updateFollowUpSchema = z.object(fields)
    .omit({ status: true, scheduledAt: true, outcome: true, completedAt: true, category: true })
    .partial()
    .extend({ expectedVersion: z.number().int().safe().positive() })
    .strict()
    .refine(
        (value) => Object.keys(value).some((key) => key !== "expectedVersion"),
        "At least one follow-up field is required",
    );

export const followUpCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("complete"), expectedVersion: z.number().int().safe().positive(), outcome: requiredString("Completion outcome", 2000) }).strict(),
    z.object({ command: z.literal("cancel"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Cancellation reason", 2000) }).strict(),
    z.object({ command: z.literal("reopen"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Reopen reason", 2000) }).strict(),
    z.object({ command: z.literal("reschedule"), expectedVersion: z.number().int().safe().positive(), scheduledAt: isoTimestampSchema, reason: requiredString("Reschedule reason", 2000) }).strict(),
]);
