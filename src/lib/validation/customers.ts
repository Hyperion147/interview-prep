import { z } from "zod";

const contactSchema = z.object({
    type: z.enum(["email", "phone"]),
    value: z.string().trim().min(3).max(320),
    source: z.enum(["observed", "user_supplied", "provider", "staff", "auth_claim"]),
    primary: z.boolean().optional(),
}).strict();

export const createCustomerSchema = z.object({
    displayName: z.string().trim().min(1).max(160),
    contacts: z.array(contactSchema).max(10).optional(),
}).strict();

export const linkCustomerIdentitySchema = z.object({
    authUserId: z.string().uuid(),
    reason: z.string().trim().min(5).max(500),
}).strict();

export const revokeCustomerIdentitySchema = z.object({
    reason: z.string().trim().min(5).max(500),
}).strict();
