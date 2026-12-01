import { z } from "zod";
import { monetaryAmount, nonNegativeInteger, positiveInteger, requiredString, urlSchema } from "./common";

const fields = {
    name: requiredString("Package name", 180),
    category: z.enum(["domestic", "international"]),
    country: requiredString("Country", 120),
    state: requiredString("State", 120),
    city: requiredString("City", 120),
    description: requiredString("Description", 10_000),
    region: requiredString("Region", 120),
    locationLabel: z.string().trim().max(180),
    imageUrl: urlSchema,
    hotel: z.string().trim().max(180),
    rating: z.number().finite().min(0).max(5),
    features: z.array(requiredString("Feature", 160)).max(30),
    durationDays: positiveInteger.max(365),
    durationNights: nonNegativeInteger.max(365),
    price: monetaryAmount.max(9_999_999_999.99),
};
export const createPackageSchema = z.object({
    ...fields,
    region: fields.region.default("India"),
    locationLabel: fields.locationLabel.optional(),
    imageUrl: fields.imageUrl.default("https://images.unsplash.com/photo-1506461883276-594a12b11cf3?q=80&w=1200"),
    hotel: fields.hotel.default("Premium accommodation"),
    rating: fields.rating.default(4.5),
    features: fields.features.default([]),
}).strict();
export const updatePackageSchema = z.object(fields).partial().extend({
    expectedVersion: z.number().int().positive(),
}).strict().refine(
    (value) => Object.keys(value).some((key) => key !== "expectedVersion"),
    "At least one package field is required",
);

export const packageCommandSchema = z.discriminatedUnion("command", [
    z.object({
        command: z.literal("publish"),
        expectedVersion: z.number().int().positive(),
    }).strict(),
    z.object({
        command: z.literal("unpublish"),
        expectedVersion: z.number().int().positive(),
    }).strict(),
    z.object({
        command: z.literal("retire"),
        expectedVersion: z.number().int().positive(),
        reason: requiredString("Retirement reason", 500),
    }).strict(),
    z.object({
        command: z.literal("restore"),
        expectedVersion: z.number().int().positive(),
        reason: requiredString("Restore reason", 500),
    }).strict(),
]);

export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;
export type PackageCommandInput = z.infer<typeof packageCommandSchema>;
