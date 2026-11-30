import { z } from "zod";
import { emailSchema, internationalPhoneSchema, isoTimestampSchema, monetaryAmount, nonNegativeInteger, requiredString } from "./common";

const fields = {
    applicantName: requiredString("Applicant name", 160),
    email: emailSchema,
    phone: internationalPhoneSchema,
    passportNumber: requiredString("Passport number", 40),
    destinationCountry: requiredString("Destination country", 120),
    visaType: requiredString("Visa type", 100),
    status: z.enum(["draft", "processed", "published", "document_collection", "internal_review", "ready_for_submission", "submitted", "awaiting_decision", "approved", "rejected", "completed"]),
    documentStatus: z.enum(["pending", "partial", "submitted", "verified"]),
    progress: nonNegativeInteger.max(100),
    applicationValue: monetaryAmount.max(9_999_999_999.99),
    notes: z.string().trim().max(10_000).nullable(),
    submittedAt: z.union([isoTimestampSchema, z.literal("")]).nullable(),
};
export const createVisaSchema = z.object({
    ...fields,
    status: z.literal("draft").default("draft"),
    documentStatus: z.literal("pending").default("pending"),
    progress: z.literal(0).default(0),
    applicationValue: fields.applicationValue.default(0),
    notes: fields.notes.optional().default(null),
    submittedAt: fields.submittedAt.optional().default(null),
}).strict();
export const updateVisaSchema = z.object(fields)
    .omit({ status: true, documentStatus: true, progress: true, submittedAt: true })
    .partial()
    .extend({ expectedVersion: z.number().int().safe().positive() })
    .strict().refine(
    (value) => Object.keys(value).some((key) => key !== "expectedVersion"),
    "At least one visa field is required",
);

export const visaCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("request_documents"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("begin_internal_review"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("mark_ready_for_submission"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("record_submission"), expectedVersion: z.number().int().safe().positive(), evidence: requiredString("Submission evidence", 1000) }).strict(),
    z.object({ command: z.literal("record_decision"), expectedVersion: z.number().int().safe().positive(), decision: z.enum(["approved", "rejected"]), evidence: requiredString("Decision evidence", 1000) }).strict(),
    z.object({ command: z.literal("complete"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Completion reason", 1000) }).strict(),
    z.object({ command: z.literal("publish"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("unpublish"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Visibility reason", 1000) }).strict(),
]);
