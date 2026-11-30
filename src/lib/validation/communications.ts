import { z } from "zod";
import { requiredString, uuidSchema } from "./common";

export const inboxUpdateSchema = z.object({
    inboxStatus: z.enum(["open", "done"]).optional(),
    important: z.boolean().optional(),
    assignedAgentId: uuidSchema.nullable().optional(),
    markViewed: z.literal(true).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "At least one inbox field is required");
export const noteSchema = z.object({ note: requiredString("Note", 2000) }).strict();
export const outboundWhatsappSchema = z.object({
    message: z.string().trim().max(1500).optional(),
    templateName: z.string().trim().regex(/^[a-z0-9_]*$/).max(512).optional(),
    language: z.string().trim().regex(/^[a-z]{2,3}(?:_[A-Z]{2})?$/).max(10).default("en_US"),
}).strict().refine((value) => Boolean(value.message) !== Boolean(value.templateName), {
    message: "Provide either a message or a template name",
    path: ["message"],
});
export const automationUpdateSchema = z.object({
    autoReplyEnabled: z.boolean().optional(),
    handoffRequired: z.boolean().optional(),
    markViewed: z.literal(true).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "At least one automation field is required");
export const acceptInsightSchema = z.object({
    historyId: uuidSchema,
    editedReply: z.string().trim().max(1500).nullable().optional(),
}).strict();
export const whatsappSettingsSchema = z.object({ enabled: z.boolean() }).strict();
export const chatRequestSchema = z.object({
    message: requiredString("Message", 1500),
    interactionId: z.string().trim().max(300).optional().default(""),
}).strict();
