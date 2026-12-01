import { z } from "zod";
import { dateOnlySchema, emailSchema, isoTimestampSchema, optionalPhoneSchema, requiredString, uuidSchema } from "./common";

export const emergencyContactSchema = z.object({
    name: z.string().trim().max(160).optional(),
    phone: z.union([z.string().trim().regex(/^\+?[1-9]\d{6,14}$/), z.literal("")]).optional(),
    relationship: z.string().trim().max(60).optional(),
}).strict();
export const preferencesSchema = z.object({
    dietary: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
    accessibility: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
    hotel: z.string().trim().max(180).optional(),
    airline: z.string().trim().max(100).optional(),
    seat: z.string().trim().max(30).optional(),
}).strict();
export const createTravelerGroupSchema = z.object({
    name: requiredString("Group name", 180),
    customerEmail: emailSchema,
    primaryName: requiredString("Primary traveler", 160),
    phone: optionalPhoneSchema,
    leadId: uuidSchema.nullable().optional(),
    emergencyContact: emergencyContactSchema.default({}),
}).strict();
const travelerFields = {
    fullName: requiredString("Traveler name", 160),
    email: z.union([emailSchema, z.literal("")]).nullable(),
    phone: optionalPhoneSchema,
    relationship: requiredString("Relationship", 60),
    dateOfBirth: z.union([dateOnlySchema, z.literal("")]).nullable(),
    nationality: z.string().trim().max(100).nullable(),
    passportLast4: z.union([z.string().trim().regex(/^[A-Za-z0-9]{4}$/), z.literal("")]).nullable(),
    passportCountry: z.string().trim().max(100).nullable(),
    passportExpiry: z.union([dateOnlySchema, z.literal("")]).nullable(),
    preferences: preferencesSchema,
};
export const createTravelerSchema = z.object({
    ...travelerFields,
    email: travelerFields.email.optional().default(null),
    phone: travelerFields.phone.optional().default(null),
    relationship: travelerFields.relationship.default("traveler"),
    dateOfBirth: travelerFields.dateOfBirth.optional().default(null),
    nationality: travelerFields.nationality.optional().default(null),
    passportLast4: travelerFields.passportLast4.optional().default(null),
    passportCountry: travelerFields.passportCountry.optional().default(null),
    passportExpiry: travelerFields.passportExpiry.optional().default(null),
    preferences: travelerFields.preferences.default({}),
}).strict();
export const updateTravelerGroupSchema = z.object({
    name: requiredString("Group name", 180).optional(),
    customerEmail: emailSchema.optional(),
    emergencyContact: emergencyContactSchema.optional(),
    expectedVersion: z.number().int().safe().positive(),
}).strict().refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), "At least one group field is required");
export const travelerGroupCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("activate"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("complete"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Completion reason", 1000) }).strict(),
    z.object({ command: z.literal("archive"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Archive reason", 1000) }).strict(),
    z.object({ command: z.literal("restore"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Restore reason", 1000) }).strict(),
    z.object({ command: z.literal("assign_agent"), expectedVersion: z.number().int().safe().positive(), agentId: uuidSchema.nullable(), reason: requiredString("Assignment reason", 1000) }).strict(),
]);
export const updateTravelerSchema = z.object(travelerFields).partial().extend({ expectedVersion: z.number().int().safe().positive() }).strict()
    .refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), "At least one traveler field is required");
export const createDocumentSchema = z.object({
    travelerId: uuidSchema,
    type: requiredString("Document type", 100),
    label: requiredString("Document label", 180),
    status: z.literal("requested").default("requested"),
    storagePath: z.string().trim().max(1000).nullable().optional(),
    expiresAt: dateOnlySchema.nullable().optional(),
}).strict();
export const updateDocumentSchema = z.object({
    command: z.enum(["record_received", "begin_review", "approve", "reject", "request_replacement", "expire"]),
    expectedVersion: z.number().int().safe().positive(),
    reason: z.string().trim().min(3).max(1000).optional(),
}).strict().superRefine((value, context) => {
    if (["reject", "request_replacement", "expire"].includes(value.command) && !value.reason)
        context.addIssue({ code: "custom", path: ["reason"], message: "A reason is required" });
});
export const checklistItemSchema = z.object({
    itemId: uuidSchema,
    command: z.enum(["record_received", "begin_review", "approve", "reject", "request_replacement"]),
    expectedVersion: z.number().int().safe().positive(),
    reason: z.string().trim().min(3).max(1000).optional(),
}).strict().superRefine((value, context) => {
    if (["reject", "request_replacement"].includes(value.command) && !value.reason)
        context.addIssue({ code: "custom", path: ["reason"], message: "A reason is required" });
});
export const createChecklistItemSchema = z.object({
    label: requiredString("Checklist label", 180),
    required: z.boolean().default(true),
    dueAt: z.union([isoTimestampSchema, dateOnlySchema]).nullable().optional(),
}).strict();
