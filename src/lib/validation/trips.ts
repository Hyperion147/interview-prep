import { z } from "zod";
import { isoTimestampSchema, monetaryAmount, requiredString, uuidSchema } from "./common";

const commandAmount = z.union([
    monetaryAmount,
    z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number),
]).pipe(monetaryAmount.min(1).max(1_000_000_000));

export const tripCommandSchema = z.discriminatedUnion("action", [
    z.object({ id: uuidSchema, action: z.literal("propose"), itinerary: requiredString("Itinerary", 6000), total: commandAmount, dueAt: isoTimestampSchema }).strict(),
    z.object({ id: uuidSchema, action: z.literal("accept") }).strict(),
    z.object({ id: uuidSchema, action: z.literal("book") }).strict(),
    z.object({ id: uuidSchema, action: z.literal("pay") }).strict(),
]);
