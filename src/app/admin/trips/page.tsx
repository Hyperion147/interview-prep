import { desc, eq, inArray, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AdminSkeleton } from "@/components/admin-skeleton";
import { db } from "@/db";
import { leads } from "@/db/schema/leads";
import { tripWorkflow } from "@/db/schema/trip-workflow";
import { canAccess } from "@/lib/auth/authorization";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CopyTripsLink, TripActions } from "@/components/trip-actions";

export const instant = false;

export default function TripsPage() {
    return (
        <main className="mx-auto max-w-6xl space-y-6 p-6 sm:p-8">
            <header>
                <h1 className="text-3xl font-semibold tracking-tight">Trips</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                    Publish versioned proposals and confirm internal bookings.
                    Supplier and payment verification remain separate.
                </p>
            </header>
            <Suspense
                fallback={
                    <AdminSkeleton
                        variant="cards"
                        embedded
                        label="Loading trips"
                    />
                }
            >
                <TripsContent />
            </Suspense>
        </main>
    );
}

async function TripsContent() {
    if (!(await canAccess(PERMISSIONS.tripsRead))) redirect("/admin");
    const canWrite = await canAccess(PERMISSIONS.tripsWrite);
    const canReadFinancials = await canAccess(PERMISSIONS.financeRead);
    const rows = await db
        .select({
            id: leads.id,
            leadVersion: leads.version,
            name: leads.fullName,
            destination: leads.destination,
            email: leads.email,
            stage: tripWorkflow.stage,
            tripVersion: tripWorkflow.version,
            proposalRevision: tripWorkflow.proposalRevision,
            acceptedRevision: tripWorkflow.acceptedRevision,
            acceptedAt: tripWorkflow.acceptedAt,
            itinerary: tripWorkflow.itinerary,
            dueAt: tripWorkflow.dueAt,
            total: canReadFinancials
                ? tripWorkflow.total
                : sql<number | null>`null`,
            status: leads.status,
        })
        .from(leads)
        .leftJoin(tripWorkflow, eq(tripWorkflow.leadId, leads.id))
        .where(
            inArray(leads.status, [
                "new",
                "contacted",
                "qualified",
                "proposal_sent",
                "won",
            ]),
        )
        .orderBy(desc(leads.createdAt));
    const trips = rows.filter((row) => row.stage || row.status !== "won");
    return (
        <div className="grid gap-4 xl:grid-cols-2">
            {trips.map((row) => (
                <Card key={row.id}>
                    <CardHeader>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <CardTitle>{row.destination}</CardTitle>
                            <Badge variant="secondary">
                                {row.stage ?? "Ready to quote"}
                            </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {row.name}
                            {row.total
                                ? ` · quoted estimate ₹${row.total.toLocaleString("en-IN")}`
                                : ""}
                        </p>
                    </CardHeader>
                    <CardContent>
                        {canWrite && !row.stage &&
                            (row.email ? (
                                <TripActions id={row.id} action="propose" version={row.leadVersion} />
                            ) : (
                                <p className="text-sm">
                                    Add the customer’s email to the lead before
                                    publishing.
                                </p>
                            ))}
                        {row.stage === "proposed" && (
                            <div className="space-y-3">
                                <p className="text-sm text-muted-foreground">
                                    Revision {row.proposalRevision} · awaiting customer acceptance.
                                </p>
                                {canWrite && row.tripVersion && row.proposalRevision && row.itinerary && row.total && row.dueAt && (
                                    <TripActions id={row.id} action="revise" version={row.tripVersion} proposalRevision={row.proposalRevision} initial={{ itinerary: row.itinerary, total: row.total, dueAt: row.dueAt.toISOString().slice(0, 10) }} />
                                )}
                                <CopyTripsLink />
                            </div>
                        )}
                        {canWrite && row.stage === "accepted" && (
                            <div className="space-y-3">
                                <p className="text-sm text-muted-foreground">Customer accepted revision {row.acceptedRevision}{row.acceptedAt ? ` on ${row.acceptedAt.toLocaleDateString("en-IN")}` : " (legacy acceptance time unavailable)"}. Confirming creates operational review tasks; it does not prove supplier or payment confirmation.</p>
                                {row.tripVersion && <TripActions id={row.id} action="book" version={row.tripVersion} />}
                            </div>
                        )}
                    </CardContent>
                </Card>
            ))}
            {!trips.length && (
                <p className="text-sm text-muted-foreground">
                    No open leads or trips yet.
                </p>
            )}
        </div>
    );
}
