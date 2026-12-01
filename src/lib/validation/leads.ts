import { z } from "zod";
import { emailSchema, internationalPhoneSchema, isoTimestampSchema, monetaryAmount, positiveInteger, requiredString } from "./common";

export const leadStatuses = ["new", "contacted", "qualified", "proposal_sent", "won", "lost"] as const;
export const leadSources = ["website", "referral", "social_media", "walk_in", "phone", "other"] as const;

const leadFields = {
    fullName: requiredString("Customer name", 160),
    email: z.union([emailSchema, z.literal("")]),
    phone: internationalPhoneSchema,
    destination: requiredString("Destination", 120),
    status: z.enum(leadStatuses),
    source: z.enum(leadSources),
    travelers: positiveInteger.max(100),
    estimatedValue: monetaryAmount.max(9_999_999_999.99),
    notes: z.string().trim().max(10_000).nullable(),
    nextFollowUpAt: z.union([isoTimestampSchema, z.literal("")]).nullable(),
};

export const createLeadSchema = z.object({
    ...leadFields,
    status: z.literal("new").default("new"),
    source: leadFields.source.default("website"),
    travelers: leadFields.travelers.default(1),
    estimatedValue: leadFields.estimatedValue.default(0),
    notes: leadFields.notes.optional().default(null),
    nextFollowUpAt: leadFields.nextFollowUpAt.optional().default(null),
}).strict();

export const updateLeadSchema = z.object(leadFields)
    .omit({ status: true })
    .partial()
    .extend({ expectedVersion: positiveInteger })
    .strict()
    .refine(
    (value) => Object.keys(value).some((key) => key !== "expectedVersion"),
    "At least one lead field is required",
);

export const leadCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("mark_contacted"), expectedVersion: positiveInteger }).strict(),
    z.object({ command: z.literal("qualify"), expectedVersion: positiveInteger }).strict(),
    z.object({ command: z.literal("close_lost"), expectedVersion: positiveInteger, reason: requiredString("Loss reason", 1000) }).strict(),
    z.object({ command: z.literal("reopen"), expectedVersion: positiveInteger, reason: requiredString("Reopen reason", 1000) }).strict(),
]);

export const enquirySchema = z.object({
    fullName: requiredString("Name", 160),
    email: z.union([emailSchema, z.literal("")]),
    phone: internationalPhoneSchema,
    destination: z.string().trim().max(120),
    source: z.enum(leadSources),
}).strict();
