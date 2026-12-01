import { z } from "zod";
import { requiredString, uuidSchema } from "./common";

const conversationVersion = z.number().int().safe().positive();
export const conversationCommandSchema = z.discriminatedUnion("command", [
    z.object({ command: z.literal("assign"), expectedVersion: conversationVersion, agentId: uuidSchema, reason: requiredString("Assignment reason", 1000) }).strict(),
    z.object({ command: z.literal("unassign"), expectedVersion: conversationVersion, reason: requiredString("Unassignment reason", 1000) }).strict(),
    z.object({ command: z.literal("mark_read"), expectedVersion: conversationVersion }).strict(),
    z.object({ command: z.literal("mark_unread"), expectedVersion: conversationVersion }).strict(),
    z.object({ command: z.literal("request_handoff"), expectedVersion: conversationVersion, reason: requiredString("Handoff reason", 1000) }).strict(),
    z.object({ command: z.literal("accept_handoff"), expectedVersion: conversationVersion }).strict(),
    z.object({ command: z.literal("resolve"), expectedVersion: conversationVersion, reason: requiredString("Resolution reason", 1000) }).strict(),
    z.object({ command: z.literal("reopen"), expectedVersion: conversationVersion, reason: requiredString("Reopen reason", 1000) }).strict(),
    z.object({ command: z.literal("set_important"), expectedVersion: conversationVersion, important: z.boolean() }).strict(),
]);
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
    autoReplyEnabled: z.boolean(),
    expectedVersion: conversationVersion,
    reason: requiredString("Automation change reason", 1000),
}).strict();
export const acceptInsightSchema = z.object({
    historyId: uuidSchema,
    editedReply: z.string().trim().max(1500).nullable().optional(),
}).strict();
export const whatsappSettingsSchema = z.object({
    enabled: z.boolean(),
    expectedVersion: conversationVersion,
    reason: requiredString("Automation policy change reason", 1000),
}).strict();
export const chatRequestSchema = z.object({
    message: requiredString("Message", 1500),
    interactionId: z.string().trim().max(300).optional().default(""),
}).strict();
