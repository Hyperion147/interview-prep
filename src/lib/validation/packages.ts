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
    status: z.enum(["draft", "active", "inactive"]),
};
export const createPackageSchema = z.object({
    ...fields,
    region: fields.region.default("India"),
    locationLabel: fields.locationLabel.optional(),
    imageUrl: fields.imageUrl.default("https://images.unsplash.com/photo-1506461883276-594a12b11cf3?q=80&w=1200"),
    hotel: fields.hotel.default("Premium accommodation"),
    rating: fields.rating.default(4.5),
    features: fields.features.default([]),
    status: fields.status.default("draft"),
}).strict();
export const updatePackageSchema = z.object(fields).partial().strict().refine(
    (value) => Object.keys(value).length > 0,
    "At least one package field is required",
);
