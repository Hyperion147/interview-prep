import { z } from "zod";

export const uuidSchema = z.uuid("Must be a valid UUID");
export const requiredString = (label: string, max: number) =>
    z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
export const optionalString = (max: number) =>
    z.string().trim().max(max).optional().nullable();
export const emailSchema = z.email().trim().toLowerCase().max(254);
export const optionalEmailSchema = z.union([emailSchema, z.literal("")]).optional();
export const internationalPhoneSchema = z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{6,14}$/, "Enter a valid international phone number")
    .max(16);
export const optionalPhoneSchema = z
    .union([internationalPhoneSchema, z.literal("")])
    .optional()
    .nullable();
export const positiveInteger = z.number().int().safe().positive();
export const nonNegativeInteger = z.number().int().safe().nonnegative();
export const monetaryAmount = z.number().finite().safe().nonnegative();
export const isoCurrencySchema = z.string().regex(/^[A-Z]{3}$/);
export const isoTimestampSchema = z.string().trim().max(40).refine(
    (value) =>
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?$/.test(value) &&
        !Number.isNaN(new Date(value).getTime()),
    "Must be a valid ISO timestamp",
);
export const dateOnlySchema = z.iso.date();
export const urlSchema = z.url().max(600);
export const paginationLimitSchema = z.number().int().min(1).max(100);
export const searchSchema = z.string().trim().max(200);

export const routeIdSchema = z.object({ id: uuidSchema }).strict();
export const documentRouteIdSchema = z.object({ documentId: uuidSchema }).strict();

export function emptyToNull(value: string | null | undefined) {
    return value === undefined ? undefined : value === null || value === "" ? null : value;
}
