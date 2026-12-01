import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { travelPackages } from "@/db/schema/packages";

export async function GET() {
    try {
        const rows = await db
            .select({
                id: travelPackages.id,
                name: travelPackages.name,
                locationLabel: travelPackages.locationLabel,
                region: travelPackages.region,
                state: travelPackages.state,
                imageUrl: travelPackages.imageUrl,
                price: travelPackages.price,
                durationDays: travelPackages.durationDays,
                durationNights: travelPackages.durationNights,
                hotel: travelPackages.hotel,
                rating: travelPackages.rating,
                features: travelPackages.features,
            })
            .from(travelPackages)
            .where(eq(travelPackages.status, "active"))
            .orderBy(asc(travelPackages.name));
        return Response.json(rows, {
            headers: {
                "Cache-Control": "no-store",
            },
        });
    } catch (error) {
        console.error("GET public packages failed", error);
        return Response.json(
            { error: "Unable to load packages" },
            { status: 500 },
        );
    }
}
