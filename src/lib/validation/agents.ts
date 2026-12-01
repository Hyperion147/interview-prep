import { z } from "zod";
import { AGENT_PERMISSION_OPTIONS } from "@/lib/auth/permissions";
import { emailSchema, optionalPhoneSchema, requiredString } from "./common";

const permissionValues: readonly string[] = AGENT_PERMISSION_OPTIONS;
const permissionsSchema = z.array(z.string()).max(permissionValues.length).superRefine((values, context) => {
    const seen = new Set<string>();
    values.forEach((value, index) => {
        if (!permissionValues.includes(value as never))
            context.addIssue({ code: "custom", path: [index], message: "Unknown permission" });
        if (seen.has(value))
            context.addIssue({ code: "custom", path: [index], message: "Duplicate permission" });
        seen.add(value);
    });
});

export const createAgentSchema = z.object({
    fullName: requiredString("Name", 160),
    email: emailSchema,
    password: z.string().min(8).max(128),
    phone: optionalPhoneSchema,
    permissions: permissionsSchema.default([]),
}).strict();

export const updateAgentSchema = z.object({
    fullName: requiredString("Name", 160).optional(),
    phone: optionalPhoneSchema,
    expectedVersion: z.number().int().safe().positive(),
}).strict().refine((value) => Object.keys(value).some((key) => key !== "expectedVersion"), "At least one agent field is required");

export const agentCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("activate"), expectedVersion: z.number().int().safe().positive() }).strict(),
    z.object({ command: z.literal("suspend"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Suspension reason", 1000), replacementAgentId: z.string().uuid().nullable().optional() }).strict(),
    z.object({ command: z.literal("reactivate"), expectedVersion: z.number().int().safe().positive(), reason: requiredString("Reactivation reason", 1000) }).strict(),
    z.object({ command: z.literal("update_permissions"), expectedVersion: z.number().int().safe().positive(), permissions: permissionsSchema, reason: requiredString("Permission change reason", 1000) }).strict(),
]);
