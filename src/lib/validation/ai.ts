import { z } from "zod";

export const leadInsightSchema = z.object({
    summary: z.string().trim().min(1).max(1200),
    intent: z.enum(["researching", "planning", "ready_to_book", "support", "unknown"]),
    sentiment: z.enum(["positive", "neutral", "negative"]),
    priority: z.enum(["low", "medium", "high"]),
    missingDetails: z.array(z.string().trim().min(1).max(160)).max(6),
    suggestedReply: z.string().trim().min(1).max(600),
    handoffRequired: z.boolean(),
    extractedDetails: z.object({
        destination: z.string().trim().min(1).max(120).optional(),
        travelers: z.number().int().safe().min(1).max(100).optional(),
        budget: z.number().finite().safe().nonnegative().max(9_999_999_999.99).optional(),
        travelDates: z.string().trim().min(1).max(200).optional(),
    }).strict(),
}).strict();

export type LeadInsightOutput = z.infer<typeof leadInsightSchema>;

export function parseLeadInsightText(text: string): LeadInsightOutput {
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        throw new Error("Gemini returned malformed JSON");
    }
    const result = leadInsightSchema.safeParse(value);
    if (!result.success) throw new Error("Gemini returned an invalid lead insight");
    return result.data;
}
