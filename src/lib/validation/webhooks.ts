import { z } from "zod";

const messageSchema = z.object({
    id: z.string().min(1).max(200),
    from: z.string().regex(/^\d{7,15}$/),
    timestamp: z.string().regex(/^\d{1,16}$/).optional(),
    type: z.string().max(50).optional(),
    text: z.object({ body: z.string().max(100_000).optional() }).passthrough().optional(),
    button: z.object({ text: z.string().max(100_000).optional() }).passthrough().optional(),
    interactive: z.unknown().optional(),
}).passthrough();

const statusSchema = z.object({
    id: z.string().min(1).max(200),
    status: z.string().min(1).max(50),
    timestamp: z.string().regex(/^\d{1,16}$/).optional(),
    errors: z.array(z.object({ title: z.string().max(500).optional(), message: z.string().max(1000).optional() }).passthrough()).max(20).optional(),
}).passthrough();

export const whatsappWebhookSchema = z.object({
    object: z.string().optional(),
    entry: z.array(z.object({
        changes: z.array(z.object({
            field: z.string().optional(),
            value: z.object({
                metadata: z.object({ phone_number_id: z.string().min(1).max(100) }).passthrough().optional(),
                contacts: z.array(z.object({
                    profile: z.object({ name: z.string().max(160).optional() }).passthrough().optional(),
                    wa_id: z.string().regex(/^\d{7,15}$/).optional(),
                }).passthrough()).max(100).optional(),
                messages: z.array(messageSchema).max(100).optional(),
                statuses: z.array(statusSchema).max(100).optional(),
            }).passthrough(),
        }).passthrough()).max(100).optional(),
    }).passthrough()).max(100).optional(),
}).passthrough();
