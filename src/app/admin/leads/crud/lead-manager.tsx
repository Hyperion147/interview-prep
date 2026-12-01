"use client";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SelectField } from "@/components/ui/select-field";

import {
    Table,
    TableHeader,
    TableBody,
    TableRow,
    TableHead,
    TableCell,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
    Pencil,
    Plus,
    Search,
    MessageCircle,
    PauseCircle,
    PlayCircle,
    AlertTriangle,
    UserRound,
    X,
} from "lucide-react";
import { useLeads } from "./use-leads";
import {
    leadSources,
    leadStatuses,
    type Lead,
    type LeadDraft,
    type LeadStatus,
} from "./types";
import { LeadAutomationPanel } from "./lead-automation-panel";

const emptyDraft: LeadDraft = {
    fullName: "",
    email: "",
    phone: "",
    destination: "",
    status: "new",
    source: "website",
    travelers: 1,
    estimatedValue: 0,
    notes: "",
    nextFollowUpAt: "",
};
const labels: Record<LeadStatus, string> = {
    new: "New",
    contacted: "Contacted",
    qualified: "Qualified",
    proposal_sent: "Proposal sent",
    won: "Won",
    lost: "Lost",
};
const statusStyles: Record<LeadStatus, string> = {
    new: "bg-blue-50 text-blue-700 ring-blue-600/20",
    contacted: "bg-amber-50 text-amber-700 ring-amber-600/20",
    qualified: "bg-violet-50 text-violet-700 ring-violet-600/20",
    proposal_sent: "bg-cyan-50 text-cyan-700 ring-cyan-600/20",
    won: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    lost: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

function Field({
    label,
    children,
}: {
    label: string;
    children: React.ReactNode;
}) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-slate-700">
                {label}
            </span>
            {children}
        </label>
    );
}

const inputClass =
    "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15";

function LeadForm({
    initial,
    canReadFinance,
    onCancel,
    onSave,
}: {
    initial: LeadDraft;
    canReadFinance: boolean;
    onCancel: () => void;
    onSave: (lead: LeadDraft) => void | Promise<void>;
}) {
    const [draft, setDraft] = useState(initial);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const set = <K extends keyof LeadDraft>(key: K, value: LeadDraft[K]) =>
        setDraft((current) => ({ ...current, [key]: value }));
    async function submit(event: FormEvent) {
        event.preventDefault();
        setSaving(true);
        setError(null);
        try {
            await onSave(draft);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Failed to save lead",
            );
            setSaving(false);
        }
    }

    return (
        <form onSubmit={submit}>
            <div className="grid gap-4 p-6 sm:grid-cols-2">
                <Field label="Full name">
                    <Input
                        className={inputClass}
                        onChange={(e) => set("fullName", e.target.value)}
                        placeholder="e.g. Aditi Sharma"
                        required
                        value={draft.fullName}
                    />
                </Field>
                <Field label="Email address">
                    <Input
                        className={inputClass}
                        onChange={(e) => set("email", e.target.value)}
                        placeholder="name@example.com"
                        required
                        type="email"
                        value={draft.email}
                    />
                </Field>
                <Field label="Phone number">
                    <Input
                        className={inputClass}
                        onChange={(e) => set("phone", e.target.value)}
                        placeholder="+91 98765 43210"
                        required
                        value={draft.phone}
                    />
                </Field>
                <Field label="Destination">
                    <Input
                        className={inputClass}
                        onChange={(e) => set("destination", e.target.value)}
                        placeholder="e.g. Canada"
                        required
                        value={draft.destination}
                    />
                </Field>
                <Field label="Lead source">
                    <SelectField
                        className="h-10"
                        onValueChange={(value) =>
                            set("source", value as LeadDraft["source"])
                        }
                        value={draft.source}
                        options={leadSources.map((value) => ({
                            value,
                            label: value.replaceAll("_", " "),
                        }))}
                    />
                </Field>
                <Field label="Number of travelers">
                    <Input
                        className={inputClass}
                        min="1"
                        onChange={(e) =>
                            set("travelers", Number(e.target.value))
                        }
                        required
                        type="number"
                        value={draft.travelers}
                    />
                </Field>
                {canReadFinance && <Field label="Estimated value (₹)">
                    <Input
                        className={inputClass}
                        min="0"
                        onChange={(e) =>
                            set("estimatedValue", Number(e.target.value))
                        }
                        type="number"
                        value={draft.estimatedValue}
                    />
                </Field>}
                <Field label="Next follow-up">
                    <Input
                        className={inputClass}
                        onChange={(e) => set("nextFollowUpAt", e.target.value)}
                        type="date"
                        value={draft.nextFollowUpAt}
                    />
                </Field>
                <div className="sm:col-span-2">
                    <Field label="Notes">
                        <Textarea
                            className={`${inputClass} h-24 resize-none py-2.5`}
                            onChange={(e) => set("notes", e.target.value)}
                            placeholder="Add context, requirements, or the next action…"
                            value={draft.notes}
                        />
                    </Field>
                </div>
            </div>
            <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
                {error && (
                    <p className="mr-auto text-sm font-medium text-rose-600">
                        {error}
                    </p>
                )}
                <Button
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    onClick={onCancel}
                    type="button"
                >
                    Cancel
                </Button>
                <Button
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={saving}
                    type="submit"
                >
                    {saving ? "Saving…" : "Save lead"}
                </Button>
            </div>
        </form>
    );
}

function Dialog({
    title,
    subtitle,
    children,
    onClose,
}: {
    title: string;
    subtitle: string;
    children: React.ReactNode;
    onClose: () => void;
}) {
    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-sm"
            onMouseDown={(e) => {
                if (e.currentTarget === e.target) onClose();
            }}
        >
            <div className="my-4 w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
                <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
                    <div>
                        <h2 className="text-lg font-bold text-slate-950">
                            {title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            {subtitle}
                        </p>
                    </div>
                    <Button
                        aria-label="Close dialog"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        onClick={onClose}
                    >
                        <X className="size-5" />
                    </Button>
                </div>
                {children}
            </div>
        </div>
    );
}

export function LeadManager({ canWrite, canUseAi, canManageAutomation, canReadFinance }: { canWrite: boolean; canUseAi: boolean; canManageAutomation: boolean; canReadFinance: boolean }) {
    const { leads, createLead, updateLead, commandLead } = useLeads();
    async function runLeadCommand(lead: Lead, command: "mark_contacted" | "qualify" | "close_lost" | "reopen") {
        const requiresReason = command === "close_lost" || command === "reopen";
        const reason = requiresReason ? window.prompt(command === "close_lost" ? "Why was this lead lost?" : "Why is this lead being reopened?")?.trim() : undefined;
        if (requiresReason && !reason) return;
        try { await commandLead(lead, command, reason); }
        catch (error) { toast.error(error instanceof Error ? error.message : "Could not change lead state"); }
    }
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState<LeadStatus | "all">("all");
    const [editing, setEditing] = useState<Lead | "new" | null>(null);
    const [automating, setAutomating] = useState<Lead | null>(null);
    const [reviewOnly, setReviewOnly] = useState(false);
    const [globalAutomation, setGlobalAutomation] = useState(false);
    const [globalAutomationVersion, setGlobalAutomationVersion] = useState(1);
    useEffect(() => {
        if (!canManageAutomation) return;
        fetch("/api/whatsapp/settings")
            .then((response) => (response.ok ? response.json() : null))
            .then((settings) => {
                if (settings) {
                    setGlobalAutomation(settings.whatsappAutoReplyEnabled);
                    setGlobalAutomationVersion(settings.version);
                }
            });
    }, [canManageAutomation]);
    const filtered = useMemo(
        () =>
            leads.filter(
                (lead) =>
                    (status === "all" || lead.status === status) &&
                    (!reviewOnly || lead.handoffRequired) &&
                    [
                        lead.fullName,
                        lead.email,
                        lead.phone,
                        lead.destination,
                    ].some((value) =>
                        value.toLowerCase().includes(search.toLowerCase()),
                    ),
            ),
        [leads, reviewOnly, search, status],
    );
    const pipelineValue = leads.filter(
        (lead) => lead.status !== "won" && lead.status !== "lost",
    ).reduce(
        (sum, lead) => sum + lead.estimatedValue,
        0,
    );

    return (
        <main className="min-h-screen bg-slate-50 text-slate-900">
            <header className="border-b border-slate-200 bg-white px-5 py-5 sm:px-8">
                <p className="text-xs font-semibold uppercase tracking-[.18em] text-blue-600">
                    CRM
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-950">
                    Lead management
                </h1>
            </header>
            <div className="p-5 sm:p-8">
                <section className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                        <h2 className="text-xl font-bold">
                            Your sales pipeline
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Create, qualify, and track every travel enquiry.
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        {canManageAutomation && <Button
                            variant="outline"
                            onClick={async () => {
                                const enabled = !globalAutomation;
                                const response = await fetch(
                                    "/api/whatsapp/settings",
                                    {
                                        method: "PATCH",
                                        headers: {
                                            "Content-Type": "application/json",
                                        },
                                        body: JSON.stringify({
                                            enabled,
                                            expectedVersion: globalAutomationVersion,
                                            reason: enabled
                                                ? "Staff enabled global automatic replies"
                                                : "Staff paused global automatic replies",
                                        }),
                                    },
                                );
                                if (response.ok) {
                                    const settings = await response.json();
                                    setGlobalAutomation(settings.whatsappAutoReplyEnabled);
                                    setGlobalAutomationVersion(settings.version);
                                } else {
                                    toast.error("Messaging policy changed. Reload and try again.");
                                }
                            }}
                        >
                            {globalAutomation ? (
                                <PauseCircle />
                            ) : (
                                <PlayCircle />
                            )}
                            {globalAutomation
                                ? "Pause AI replies"
                                : "Resume AI replies"}
                        </Button>}
                        {canWrite && <Button
                            className="inline-flex w-fit items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
                            onClick={() => setEditing("new")}
                        >
                            <Plus className="size-4" /> Add lead
                        </Button>}
                    </div>
                </section>

                <section className="mb-6 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <p className="text-sm text-slate-500">Total leads</p>
                        <p className="mt-2 text-3xl font-bold">
                            {leads.length}
                        </p>
                    </div>
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <p className="text-sm text-slate-500">
                            Qualified leads
                        </p>
                        <p className="mt-2 text-3xl font-bold">
                            {
                                leads.filter(
                                    (lead) => lead.status === "qualified",
                                ).length
                            }
                        </p>
                    </div>
                    {canReadFinance && <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                        <p className="text-sm text-slate-500">Estimated open pipeline</p>
                        <p className="mt-2 text-3xl font-bold">
                            ₹{pipelineValue.toLocaleString("en-IN")}
                        </p>
                    </div>}
                </section>

                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                            <Input
                                aria-label="Search leads"
                                className={`${inputClass} pl-9`}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search name, email, phone, or destination…"
                                value={search}
                            />
                        </div>
                        <div>
                            <SelectField
                                aria-label="Filter by status"
                                className="h-10 min-w-44 capitalize"
                                onValueChange={(value) =>
                                    setStatus(value as LeadStatus | "all")
                                }
                                value={status}
                                options={[
                                    { value: "all", label: "All statuses" },
                                    ...leadStatuses.map((value) => ({
                                        value,
                                        label: labels[value],
                                    })),
                                ]}
                            />
                        </div>
                        <Button
                            variant={reviewOnly ? "default" : "outline"}
                            onClick={() => setReviewOnly((current) => !current)}
                        >
                            <AlertTriangle /> Needs review
                        </Button>
                    </div>
                    <div className="overflow-x-auto">
                        <Table className="w-full min-w-[940px] text-left text-sm">
                            <TableHeader className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500">
                                <TableRow>
                                    <TableHead className="px-5 py-3 font-semibold">
                                        Lead
                                    </TableHead>
                                    <TableHead className="px-5 py-3 font-semibold">
                                        Destination
                                    </TableHead>
                                    <TableHead className="px-5 py-3 font-semibold">
                                        Status
                                    </TableHead>
                                    {canReadFinance && <TableHead className="px-5 py-3 font-semibold">
                                        Estimated value
                                    </TableHead>}
                                    <TableHead className="px-5 py-3 font-semibold">
                                        Follow-up
                                    </TableHead>
                                    <TableHead className="px-5 py-3 text-right font-semibold">
                                        Actions
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody className="divide-y divide-slate-100">
                                {filtered.map((lead) => (
                                    <TableRow
                                        className="hover:bg-slate-50/70"
                                        key={lead.id}
                                    >
                                        <TableCell className="px-5 py-4">
                                            <div className="flex items-center gap-3">
                                                <div className="grid size-10 place-items-center rounded-full bg-blue-50 font-bold text-blue-700">
                                                    {lead.fullName
                                                        .split(" ")
                                                        .map((part) => part[0])
                                                        .slice(0, 2)
                                                        .join("")}
                                                </div>
                                                <div>
                                                    <p className="font-semibold text-slate-900">
                                                        {lead.fullName}
                                                        {lead.unreadWhatsApp >
                                                            0 && (
                                                            <span className="ml-2 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] text-white">
                                                                {
                                                                    lead.unreadWhatsApp
                                                                }{" "}
                                                                new
                                                            </span>
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-slate-500">
                                                        {lead.email} ·{" "}
                                                        {lead.phone}
                                                    </p>
                                                    {lead.lastWhatsAppMessage && (
                                                        <p className="mt-1 max-w-64 truncate text-xs text-emerald-700">
                                                            {
                                                                lead.lastWhatsAppMessage
                                                            }
                                                        </p>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="px-5 py-4">
                                            <p className="font-medium">
                                                {lead.destination}
                                            </p>
                                            <p className="text-xs capitalize text-slate-500">
                                                {lead.travelers} traveler
                                                {lead.travelers === 1
                                                    ? ""
                                                    : "s"}{" "}
                                                ·{" "}
                                                {lead.source.replaceAll(
                                                    "_",
                                                    " ",
                                                )}
                                            </p>
                                        </TableCell>
                                        <TableCell className="px-5 py-4">
                                            <span
                                                className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${statusStyles[lead.status]}`}
                                            >
                                                {labels[lead.status]}
                                            </span>
                                            <div className="mt-2 flex gap-1">
                                                {lead.handoffRequired && (
                                                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                                        Review
                                                    </span>
                                                )}
                                                {lead.aiPriority && (
                                                    <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-violet-700">
                                                        {lead.aiPriority}
                                                    </span>
                                                )}
                                                {lead.whatsappDeliveryFailed && (
                                                    <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                                                        Delivery failed
                                                    </span>
                                                )}
                                                {lead.tripStage && (
                                                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold capitalize text-indigo-700">
                                                        {lead.tripStage} · proposal v{lead.proposalRevision}
                                                    </span>
                                                )}
                                                {lead.pendingOperationalTasks > 0 && (
                                                    <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700">
                                                        {lead.pendingOperationalTasks} ops task{lead.pendingOperationalTasks === 1 ? "" : "s"}
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>
                                        {canReadFinance && <TableCell className="px-5 py-4 font-semibold">
                                            ₹
                                            {lead.estimatedValue.toLocaleString(
                                                "en-IN",
                                            )}
                                        </TableCell>}
                                        <TableCell className="px-5 py-4 text-slate-600">
                                            {lead.nextFollowUpAt
                                                ? new Intl.DateTimeFormat(
                                                      "en-IN",
                                                      {
                                                          day: "numeric",
                                                          month: "short",
                                                          year: "numeric",
                                                      },
                                                  ).format(
                                                      new Date(
                                                          `${lead.nextFollowUpAt}T00:00:00`,
                                                      ),
                                                  )
                                                : "Not scheduled"}
                                        </TableCell>
                                        <TableCell className="px-5 py-4">
                                            <div className="flex justify-end gap-1">
                                                {canWrite && lead.status === "new" && <Button title="Mark contacted" className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600" onClick={() => void runLeadCommand(lead, "mark_contacted")}><UserRound className="size-4" /></Button>}
                                                {canWrite && lead.status === "contacted" && <Button title="Confirm qualification" className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" onClick={() => void runLeadCommand(lead, "qualify")}><PlayCircle className="size-4" /></Button>}
                                                {canWrite && ["new", "contacted", "qualified", "proposal_sent"].includes(lead.status) && <Button title="Close as lost" className="rounded-lg p-2 text-slate-400 hover:bg-amber-50 hover:text-amber-700" onClick={() => void runLeadCommand(lead, "close_lost")}><PauseCircle className="size-4" /></Button>}
                                                {canWrite && lead.status === "lost" && <Button title="Reopen lead" className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600" onClick={() => void runLeadCommand(lead, "reopen")}><PlayCircle className="size-4" /></Button>}
                                                {canUseAi && <Button
                                                    aria-label={`Open WhatsApp automation for ${lead.fullName}`}
                                                    className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"
                                                    onClick={() =>
                                                        setAutomating(lead)
                                                    }
                                                >
                                                    <MessageCircle className="size-4" />
                                                </Button>}
                                                {canWrite && <Button
                                                    aria-label={`Edit ${lead.fullName}`}
                                                    className="rounded-lg p-2 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                                                    onClick={() =>
                                                        setEditing(lead)
                                                    }
                                                >
                                                    <Pencil className="size-4" />
                                                </Button>}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {filtered.length === 0 && (
                                    <TableRow>
                                        <TableCell
                                            className="px-5 py-16 text-center"
                                            colSpan={6}
                                        >
                                            <UserRound className="mx-auto size-8 text-slate-300" />
                                            <p className="mt-3 font-semibold text-slate-700">
                                                No leads found
                                            </p>
                                            <p className="mt-1 text-sm text-slate-500">
                                                Try changing your search or
                                                status filter.
                                            </p>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
                        Showing {filtered.length} of {leads.length} leads
                    </div>
                </section>
            </div>

            {editing && (
                <Dialog
                    onClose={() => setEditing(null)}
                    subtitle={
                        editing === "new"
                            ? "Add a new enquiry to your sales pipeline."
                            : "Update the lead details and pipeline status."
                    }
                    title={editing === "new" ? "Create lead" : "Edit lead"}
                >
                    <LeadForm
                        canReadFinance={canReadFinance}
                        initial={editing === "new" ? emptyDraft : editing}
                        onCancel={() => setEditing(null)}
                        onSave={async (draft) => {
                            if (editing === "new") await createLead(draft, canReadFinance);
                            else await updateLead(editing.id, draft, canReadFinance);
                            setEditing(null);
                        }}
                    />
                </Dialog>
            )}
            {automating && (
                <LeadAutomationPanel
                    lead={automating}
                    onClose={() => setAutomating(null)}
                />
            )}
        </main>
    );
}
