"use client";
import { CommandDialog, type CommandDialogResult } from "@/components/shared/command-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { SideSheet } from "@/components/shared/side-sheet";
import { StatusBadge } from "@/components/shared/status-badge";
import { WorkspaceHeader } from "@/components/shared/workspace-header";
import { Badge } from "@/components/ui/badge";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select-field";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

import { adminRequest as fetch } from "@/lib/crm/admin-request";

import { Button } from "@/components/ui/button";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
    CalendarDays,
    MapPin,
    MoreHorizontal,
    Pencil,
    Plus,
    Search,
} from "lucide-react";
import { toast } from "sonner";
import {
    normalizePackage,
    packageCategories,
    type PackageCategory,
    type PackageDraft,
    type TravelPackage,
} from "./types";

const blank: PackageDraft = {
    name: "",
    category: "domestic",
    country: "India",
    state: "",
    city: "",
    description: "",
    region: "India",
    locationLabel: "",
    imageUrl:
        "https://images.unsplash.com/photo-1506461883276-594a12b11cf3?q=80&w=1200",
    hotel: "",
    rating: 4.5,
    features: [],
    durationDays: 1,
    durationNights: 0,
    price: 0,
};

function editablePackage(item: TravelPackage): PackageDraft {
    return {
        name: item.name,
        category: item.category,
        country: item.country,
        state: item.state,
        city: item.city,
        description: item.description,
        region: item.region,
        locationLabel: item.locationLabel,
        imageUrl: item.imageUrl,
        hotel: item.hotel,
        rating: item.rating,
        features: item.features,
        durationDays: item.durationDays,
        durationNights: item.durationNights,
        price: item.price,
    };
}
const input = "h-9";
function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block min-w-0">
            <span className="mb-1.5 block text-xs font-semibold leading-4 text-foreground">
                {label}
            </span>
            {children}
        </label>
    );
}

function PackageForm({
    item,
    onClose,
    onSaved,
}: {
    item: TravelPackage | null;
    onClose: () => void;
    onSaved: (value: TravelPackage) => void;
}) {
    const [draft, setDraft] = useState<PackageDraft>(
        item ? editablePackage(item) : blank,
    );
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const set = <K extends keyof PackageDraft>(
        key: K,
        value: PackageDraft[K],
    ) => setDraft((old) => ({ ...old, [key]: value }));
    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError("");
        try {
            const response = await fetch(
                item ? `/api/packages/${item.id}` : "/api/packages",
                {
                    method: item ? "PATCH" : "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(
                        item ? { ...draft, expectedVersion: item.version } : draft,
                    ),
                },
            );
            const data = await response.json();
            if (!response.ok)
                throw new Error(data.error ?? "Unable to save package");
            onSaved(normalizePackage(data));
        } catch (cause) {
            setError(
                cause instanceof Error
                    ? cause.message
                    : "Unable to save package",
            );
        } finally {
            setSaving(false);
        }
    }
    return (
        <form onSubmit={submit} className="min-w-0">
            <div className="space-y-7 px-4 py-5 sm:px-6">
                <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
                    <legend className="col-span-full mb-1 text-base font-semibold leading-6 text-foreground">Package details</legend>
                    <div className="sm:col-span-2">
                    <Field label="Package name">
                        <Input
                            className={input}
                            required
                            value={draft.name}
                            onChange={(e) => set("name", e.target.value)}
                            placeholder="e.g. Himalayan Adventure"
                        />
                    </Field>
                    </div>
                    <Field label="Category">
                    <SelectField
                        className="h-9 capitalize"
                        ariaLabel="Package category"
                        value={draft.category}
                        onValueChange={(value) => {
                            const category = value as PackageCategory;
                            setDraft((old) => ({
                                ...old,
                                category,
                                country: category === "domestic" ? "India" : "",
                                state: "",
                                city: "",
                            }));
                        }}
                        options={packageCategories.map((value) => ({
                            value,
                            label: value,
                        }))}
                    />
                    </Field>
                    <div className="sm:col-span-2">
                        <Field label="Description">
                            <Textarea
                                className="min-h-28 resize-y"
                                required
                                value={draft.description}
                                onChange={(e) => set("description", e.target.value)}
                            />
                        </Field>
                    </div>
                </fieldset>

                <fieldset className="grid min-w-0 gap-4 border-t pt-6 sm:grid-cols-2">
                    <legend className="col-span-full mb-1 text-base font-semibold leading-6 text-foreground">Destination</legend>
                    <Field label="Country">
                    <Input
                        className={input}
                        required
                        readOnly={draft.category === "domestic"}
                        value={draft.country}
                        onChange={(e) => set("country", e.target.value)}
                    />
                    </Field>
                    <Field label="State / region">
                    <Input
                        className={input}
                        required
                        value={draft.state}
                        onChange={(e) => set("state", e.target.value)}
                    />
                    </Field>
                    <Field label="City">
                    <Input
                        className={input}
                        required
                        value={draft.city}
                        onChange={(e) => set("city", e.target.value)}
                    />
                    </Field>
                    <Field label="Display region">
                    <Input
                        className={input}
                        required
                        value={draft.region}
                        onChange={(e) => set("region", e.target.value)}
                        placeholder="e.g. North India"
                    />
                    </Field>
                    <Field label="Location label">
                    <Input
                        className={input}
                        required
                        value={draft.locationLabel}
                        onChange={(e) => set("locationLabel", e.target.value)}
                        placeholder="e.g. Srinagar & Gulmarg"
                    />
                    </Field>
                </fieldset>

                <fieldset className="grid min-w-0 gap-4 border-t pt-6 sm:grid-cols-2">
                    <legend className="col-span-full mb-1 text-base font-semibold leading-6 text-foreground">Stay and catalogue estimate</legend>
                    <Field label="Hotel / accommodation">
                    <Input
                        className={input}
                        required
                        value={draft.hotel}
                        onChange={(e) => set("hotel", e.target.value)}
                    />
                    </Field>
                    <Field label="Rating">
                    <Input
                        className={input}
                        type="number"
                        min="0"
                        max="5"
                        step="0.1"
                        required
                        value={draft.rating}
                        onChange={(e) => set("rating", Number(e.target.value))}
                    />
                    </Field>
                    <Field label="Price per person (₹)">
                    <Input
                        className={input}
                        type="number"
                        min="0"
                        required
                        value={draft.price}
                        onChange={(e) => set("price", Number(e.target.value))}
                    />
                    </Field>
                    <Field label="Days">
                    <Input
                        className={input}
                        type="number"
                        min="1"
                        required
                        value={draft.durationDays}
                        onChange={(e) =>
                            set("durationDays", Number(e.target.value))
                        }
                    />
                    </Field>
                    <Field label="Nights">
                    <Input
                        className={input}
                        type="number"
                        min="0"
                        required
                        value={draft.durationNights}
                        onChange={(e) =>
                            set("durationNights", Number(e.target.value))
                        }
                    />
                    </Field>
                </fieldset>

                <fieldset className="grid min-w-0 gap-4 border-t pt-6">
                    <legend className="mb-1 text-base font-semibold leading-6 text-foreground">Media and inclusions</legend>
                    <Field label="Cover image URL">
                        <Input
                            className={input}
                            type="url"
                            required
                            value={draft.imageUrl}
                            onChange={(e) => set("imageUrl", e.target.value)}
                        />
                    </Field>
                    <Field label="Features (comma separated)">
                        <Textarea
                            className="min-h-24 resize-y"
                            value={draft.features.join(", ")}
                            onChange={(e) =>
                                set(
                                    "features",
                                    e.target.value
                                        .split(",")
                                        .map((value) => value.trim())
                                        .filter(Boolean),
                                )
                            }
                            placeholder="Breakfast, Guided tours, Airport transfer"
                        />
                    </Field>
                </fieldset>
            </div>
            {error && (
                <p role="alert" className="mx-4 mb-4 rounded-md border border-critical/30 bg-critical px-3 py-2 text-sm text-critical-foreground sm:mx-6">
                    {error}
                </p>
            )}
            <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
                <Button type="button" onClick={onClose} variant="outline">
                    Cancel
                </Button>
                <Button
                    type="submit"
                    disabled={saving}
                    aria-busy={saving}
                >
                    {saving
                        ? "Saving…"
                        : item
                          ? "Save changes"
                          : "Create package"}
                </Button>
            </div>
        </form>
    );
}

export function PackageManagement() {
    const [items, setItems] = useState<TravelPackage[]>([]);
    const [editing, setEditing] = useState<TravelPackage | "new" | null>(null);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState<PackageCategory | "all">("all");
    const [country, setCountry] = useState("all");
    const [state, setState] = useState("all");
    const [city, setCity] = useState("all");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [lifecycleDialog, setLifecycleDialog] = useState<{
        item: TravelPackage;
        command: "retire" | "restore";
    } | null>(null);
    async function load() {
        setLoading(true);
        setLoadError("");
        try {
            const response = await fetch("/api/packages", { cache: "no-store" });
            const data = await response.json();
            if (!response.ok)
                throw new Error(data.error ?? "Unable to load packages");
            setItems(data.map(normalizePackage));
        } catch (cause) {
            setLoadError(
                cause instanceof Error ? cause.message : "Unable to load packages",
            );
        } finally {
            setLoading(false);
        }
    }
    useEffect(() => {
        const timer = window.setTimeout(() => void load(), 0);
        return () => window.clearTimeout(timer);
    }, []);
    const countries = useMemo(
        () =>
            [
                ...new Set(
                    items
                        .filter(
                            (x) =>
                                category === "all" || x.category === category,
                        )
                        .map((x) => x.country),
                ),
            ].sort(),
        [items, category],
    );
    const states = useMemo(
        () =>
            [
                ...new Set(
                    items
                        .filter(
                            (x) => country === "all" || x.country === country,
                        )
                        .map((x) => x.state),
                ),
            ].sort(),
        [items, country],
    );
    const cities = useMemo(
        () =>
            [
                ...new Set(
                    items
                        .filter(
                            (x) =>
                                (state === "all" || x.state === state) &&
                                (country === "all" || x.country === country),
                        )
                        .map((x) => x.city),
                ),
            ].sort(),
        [items, country, state],
    );
    const shown = useMemo(
        () =>
            items.filter(
                (x) =>
                    (category === "all" || x.category === category) &&
                    (country === "all" || x.country === country) &&
                    (state === "all" || x.state === state) &&
                    (city === "all" || x.city === city) &&
                    [x.name, x.country, x.state, x.city].some((value) =>
                        value.toLowerCase().includes(search.toLowerCase()),
                    ),
            ),
        [items, search, category, country, state, city],
    );
    function resetLocation(nextCategory: PackageCategory | "all") {
        setCategory(nextCategory);
        setCountry("all");
        setState("all");
        setCity("all");
    }
    if (loading)
        return (
            <main className="min-h-screen bg-background">
                <WorkspaceHeader
                    breadcrumbs={[{ label: "Admin", href: "/admin" }, { label: "Packages" }]}
                    title="Package catalogue"
                    description="Create and manage the travel experiences published to customers."
                />
                <div className="p-4 sm:p-6 lg:p-7" role="status" aria-label="Loading packages">
                    <div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3" aria-hidden="true">
                        {Array.from({ length: 6 }, (_, index) => (
                            <div className="overflow-hidden rounded-lg border bg-card" key={index}>
                                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                                <div className="space-y-3 p-4">
                                    <Skeleton className="h-4 w-20" />
                                    <Skeleton className="h-6 w-2/3" />
                                    <Skeleton className="h-10 w-full" />
                                    <Skeleton className="h-8 w-1/2" />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </main>
        );
    if (loadError)
        return (
            <main className="min-h-screen bg-background">
                <WorkspaceHeader
                    breadcrumbs={[{ label: "Admin", href: "/admin" }, { label: "Packages" }]}
                    title="Package catalogue"
                    description="Create and manage the travel experiences published to customers."
                />
                <div className="grid min-h-[50vh] place-items-center p-6">
                    <ErrorState
                        title="Packages could not be loaded"
                        description={loadError}
                        onRetry={() => void load()}
                    />
                </div>
            </main>
        );
    async function runLifecycle(
        item: TravelPackage,
        command: "publish" | "unpublish" | "retire" | "restore",
        reason?: string,
    ): Promise<CommandDialogResult> {
        const response = await fetch(`/api/packages/${item.id}/commands`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                command,
                expectedVersion: item.version,
                ...(reason ? { reason } : {}),
            }),
        });
        const data = await response.json();
        if (response.ok) {
            const updated = normalizePackage(data);
            setItems((old) => old.map((value) => value.id === updated.id ? updated : value));
            toast.success(
                command === "publish"
                    ? "Package published"
                    : command === "unpublish"
                      ? "Package unpublished"
                      : command === "retire"
                        ? "Package retired"
                        : "Package restored to draft",
            );
            return { ok: true };
        }
        const error = data.error ?? "Unable to change package lifecycle";
        if (command === "publish" || command === "unpublish") toast.error(error);
        return { ok: false, error, conflict: response.status === 409 };
    }

    function clearFilters() {
        setSearch("");
        resetLocation("all");
    }

    return (
        <main className="min-h-screen bg-background text-foreground">
            <WorkspaceHeader
                breadcrumbs={[{ label: "Admin", href: "/admin" }, { label: "Packages" }]}
                title="Package catalogue"
                description="Create and manage the travel experiences published to customers. Prices are catalogue estimates, not live availability."
                primaryAction={
                    <Button
                        onClick={() => setEditing("new")}
                    >
                        <Plus className="size-4" />
                        New package
                    </Button>
                }
            />
            <div className="space-y-4 p-4 sm:p-6 lg:p-7">
                <section aria-label="Package filters" className="rounded-lg border bg-card">
                    <div className="flex flex-col gap-3 border-b px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                        <div>
                            <h2 className="text-base font-semibold leading-6">Catalogue records</h2>
                            <p className="text-xs leading-[1.125rem] text-muted-foreground" aria-live="polite">
                                Showing {shown.length} of {items.length} packages
                            </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-xs">
                            <Badge variant="neutral">{items.filter((x) => x.category === "domestic").length} domestic</Badge>
                            <Badge variant="neutral">{items.filter((x) => x.category === "international").length} international</Badge>
                        </div>
                    </div>
                    <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-[minmax(240px,2fr)_repeat(4,minmax(130px,1fr))]">
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                className={`${input} pl-9`}
                                aria-label="Search packages"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search packages or destinations…"
                            />
                        </div>
                        <SelectField
                            className="h-9 capitalize"
                            ariaLabel="Filter by category"
                            value={category}
                            onValueChange={(value) =>
                                resetLocation(value as PackageCategory | "all")
                            }
                            options={[
                                { value: "all", label: "All categories" },
                                ...packageCategories.map((value) => ({
                                    value,
                                    label: value,
                                })),
                            ]}
                        />
                        <SelectField
                            className="h-9"
                            ariaLabel="Filter by country"
                            value={country}
                            onValueChange={(value) => {
                                setCountry(value);
                                setState("all");
                                setCity("all");
                            }}
                            options={[
                                { value: "all", label: "All countries" },
                                ...countries.map((value) => ({
                                    value,
                                    label: value,
                                })),
                            ]}
                        />
                        <SelectField
                            className="h-9"
                            ariaLabel="Filter by state"
                            value={state}
                            onValueChange={(value) => {
                                setState(value);
                                setCity("all");
                            }}
                            options={[
                                { value: "all", label: "All states" },
                                ...states.map((value) => ({
                                    value,
                                    label: value,
                                })),
                            ]}
                        />
                        <SelectField
                            className="h-9"
                            ariaLabel="Filter by city"
                            value={city}
                            onValueChange={setCity}
                            options={[
                                { value: "all", label: "All cities" },
                                ...cities.map((value) => ({
                                    value,
                                    label: value,
                                })),
                            ]}
                        />
                    </div>
                    {(search || category !== "all" || country !== "all" || state !== "all" || city !== "all") && (
                        <div className="flex justify-end border-t px-3 py-2 sm:px-4">
                            <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
                        </div>
                    )}
                </section>
                <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                    {shown.map((item) => (
                        <article
                            key={item.id}
                            className="flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card"
                        >
                            <div className="relative aspect-[16/9] overflow-hidden bg-muted">
                                {/* User-managed package URLs are not restricted to Next Image host patterns. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={item.imageUrl}
                                    alt=""
                                    className="size-full object-cover"
                                />
                                <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2">
                                    <StatusBadge domain="publication" value={item.status} />
                                    <DropdownMenu>
                                        <DropdownMenuTrigger
                                            nativeButton
                                            render={<Button variant="secondary" size="icon-sm" aria-label={`Actions for ${item.name}`} className="bg-background/95 shadow-sm" />}
                                        >
                                            <MoreHorizontal />
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-40">
                                            {item.status !== "retired" && (
                                                <DropdownMenuItem onClick={() => setEditing(item)}>
                                                    <Pencil /> Edit
                                                </DropdownMenuItem>
                                            )}
                                            {(item.status === "draft" || item.status === "inactive") && (
                                                <DropdownMenuItem onClick={() => void runLifecycle(item, "publish")}>Publish</DropdownMenuItem>
                                            )}
                                            {item.status === "active" && (
                                                <DropdownMenuItem onClick={() => void runLifecycle(item, "unpublish")}>Unpublish</DropdownMenuItem>
                                            )}
                                            {item.status !== "retired" ? (
                                                <>
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem variant="destructive" onClick={() => setLifecycleDialog({ item, command: "retire" })}>Retire</DropdownMenuItem>
                                                </>
                                            ) : (
                                                <DropdownMenuItem onClick={() => setLifecycleDialog({ item, command: "restore" })}>Restore to draft</DropdownMenuItem>
                                            )}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </div>
                            <div className="flex flex-1 flex-col p-4">
                                <Badge variant={item.category === "domestic" ? "neutral" : "information"} className="w-fit capitalize">{item.category}</Badge>
                                <h2 className="mt-2 line-clamp-2 text-lg font-semibold leading-[1.625rem]">{item.name}</h2>
                                <p className="mt-2 line-clamp-2 text-sm leading-[1.3125rem] text-muted-foreground">
                                    {item.description}
                                </p>
                                <div className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                                    <p className="flex items-center gap-2">
                                        <MapPin className="size-3.5" />
                                        {item.city}, {item.state},{" "}
                                        {item.country}
                                    </p>
                                    <p className="flex items-center gap-2">
                                        <CalendarDays className="size-3.5" />
                                        {item.durationDays} days /{" "}
                                        {item.durationNights} nights
                                    </p>
                                </div>
                                <div className="mt-auto border-t pt-3">
                                    <div>
                                        <p className="text-xs text-muted-foreground">
                                            Catalogue estimate · per person
                                        </p>
                                        <p className="text-base font-semibold tabular-nums">
                                            ₹
                                            {item.price.toLocaleString("en-IN")}
                                        </p>
                                    </div>
                                </div>
                                {item.retirementReason && (
                                    <p className="mt-3 rounded-lg bg-critical px-3 py-2 text-xs text-critical-foreground">
                                        Retired: {item.retirementReason}
                                    </p>
                                )}
                            </div>
                        </article>
                    ))}
                    {shown.length === 0 && (
                        <EmptyState
                            className="col-span-full"
                            kind={items.length ? "no-results" : "no-records"}
                            title={items.length ? "No matching packages" : "No packages yet"}
                            description={items.length ? "Change or clear the filters to see more packages." : "Create a draft package to begin building the catalogue."}
                            action={items.length ? <Button variant="outline" onClick={clearFilters}>Clear filters</Button> : <Button onClick={() => setEditing("new")}><Plus />New package</Button>}
                        />
                    )}
                </section>
            </div>
            <SideSheet
                open={Boolean(editing)}
                onOpenChange={(open) => !open && setEditing(null)}
                title={editing === "new" ? "Create package" : "Edit package"}
                description="Add pricing, duration, and destination details. Publication is managed separately."
                className="sm:max-w-2xl"
            >
                {editing && (
                        <PackageForm
                            item={editing === "new" ? null : editing}
                            onClose={() => setEditing(null)}
                            onSaved={(value) => {
                                setItems((old) =>
                                    editing === "new"
                                        ? [value, ...old]
                                        : old.map((x) =>
                                              x.id === value.id ? value : x,
                                          ),
                                );
                                setEditing(null);
                            }}
                        />
                )}
            </SideSheet>
            <CommandDialog
                open={Boolean(lifecycleDialog)}
                onOpenChange={(open) => !open && setLifecycleDialog(null)}
                title={lifecycleDialog?.command === "restore" ? "Restore package" : "Retire package"}
                description={lifecycleDialog?.command === "restore"
                    ? `Restore “${lifecycleDialog.item.name}” to draft? It will remain hidden until it is published again.`
                    : `Retire “${lifecycleDialog?.item.name ?? "this package"}”? It will be removed from the public catalogue.`}
                currentState={lifecycleDialog?.item.status}
                targetState={lifecycleDialog?.command === "restore" ? "draft" : "retired"}
                consequences={lifecycleDialog?.command === "restore"
                    ? ["The package returns to draft.", "A separate publish command is required before customers can see it."]
                    : ["The package is removed from public results.", "Existing history is retained and the change is audited."]}
                input={{
                    label: "Reason",
                    placeholder: lifecycleDialog?.command === "restore" ? "Why is this package being restored?" : "Why is this package being retired?",
                    required: true,
                    minimumLength: 2,
                }}
                confirmLabel={lifecycleDialog?.command === "restore" ? "Restore to draft" : "Retire package"}
                destructive={lifecycleDialog?.command === "retire"}
                onConfirm={(reason) => lifecycleDialog
                    ? runLifecycle(lifecycleDialog.item, lifecycleDialog.command, reason)
                    : Promise.resolve({ ok: false, error: "No package is selected." })}
            />
        </main>
    );
}
