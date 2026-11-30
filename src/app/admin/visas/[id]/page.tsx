"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, FileText, Mail, MapPin, Phone, Save } from "lucide-react";
import { toast } from "sonner";
import { adminRequest } from "@/lib/crm/admin-request";
import { AdminSkeleton } from "@/components/admin-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { normalizeVisa, type VisaApplication } from "../crud/types";
import { VisaChecklist } from "./visa-checklist";

const lifecycleActions: Partial<Record<VisaApplication["status"], { command: string; label: string }[]>> = {
    draft: [{ command: "request_documents", label: "Request documents" }],
    processed: [{ command: "request_documents", label: "Request documents" }, { command: "begin_internal_review", label: "Begin internal review" }],
    published: [{ command: "request_documents", label: "Request documents" }],
    document_collection: [{ command: "begin_internal_review", label: "Begin internal review" }],
    internal_review: [{ command: "mark_ready_for_submission", label: "Mark ready for submission" }],
    ready_for_submission: [{ command: "record_submission", label: "Record submission" }],
    submitted: [{ command: "record_decision", label: "Record decision" }],
    awaiting_decision: [{ command: "record_decision", label: "Record decision" }],
    approved: [{ command: "complete", label: "Complete application" }],
    rejected: [{ command: "complete", label: "Close application" }],
};

function VisaApplicationDetails() {
    const { id } = useParams<{ id: string }>();
    const [application, setApplication] = useState<VisaApplication | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async (signal?: AbortSignal) => {
        const response = await adminRequest(`/api/visas/${id}`, { signal });
        if (!response.ok) throw new Error("Could not load this application.");
        setApplication(normalizeVisa(await response.json()));
    }, [id]);
    useEffect(() => { const controller = new AbortController(); void Promise.resolve().then(() => load(controller.signal)).catch((reason) => { if (!controller.signal.aborted) setError(reason.message); }); return () => controller.abort("Visa detail cleanup"); }, [load]);
    async function save() {
        if (!application) return;
        setSaving(true); setError(null);
        const response = await adminRequest(`/api/visas/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notes: application.notes || null, expectedVersion: application.version }) });
        setSaving(false);
        if (!response.ok) { const message = (await response.json().catch(() => null))?.error ?? "Failed to save changes"; setError(message); return; }
        setApplication(normalizeVisa(await response.json())); toast.success("Application notes saved");
    }
    async function run(command: string) {
        if (!application) return;
        const payload: Record<string, unknown> = { command, expectedVersion: application.version };
        if (command === "record_submission") { const evidence = window.prompt("Enter submission reference or evidence"); if (!evidence) return; payload.evidence = evidence; }
        if (command === "record_decision") { const decision = window.prompt("Enter approved or rejected")?.toLowerCase(); if (decision !== "approved" && decision !== "rejected") return; const evidence = window.prompt("Enter decision reference or evidence"); if (!evidence) return; payload.decision = decision; payload.evidence = evidence; }
        if (command === "complete" || command === "unpublish") { const reason = window.prompt("Enter a reason"); if (!reason) return; payload.reason = reason; }
        const response = await adminRequest(`/api/visas/${id}/commands`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!response.ok) return toast.error((await response.json().catch(() => null))?.error ?? "Could not update application");
        const result = await response.json(); setApplication(normalizeVisa(result.application)); toast.success("Application workflow updated");
    }
    if (!application) return error ? <main className="space-y-3 p-6"><p role="alert">{error}</p><Link href="/admin/visas" className="underline">Back to applications</Link></main> : <AdminSkeleton variant="detail" label="Loading visa application"/>;
    return <main className="min-h-screen bg-slate-50 p-5 sm:p-8"><div className="mx-auto max-w-5xl">
        <Link href="/admin/visas" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-blue-600"><ArrowLeft className="size-4"/>Back to applications</Link>
        <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row"><div><p className="text-xs font-semibold uppercase tracking-[.18em] text-blue-600">Visa application</p><h1 className="mt-1 text-3xl font-bold">{application.applicantName}</h1><p className="mt-1 text-sm text-slate-500">ID {application.id.slice(0, 8).toUpperCase()}</p></div><Button onClick={() => void save()} disabled={saving}><Save className="size-4"/>{saving ? "Saving…" : "Save notes"}</Button></div>
        {error && <p className="mt-3 text-sm text-rose-600">{error}</p>}
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]"><div className="space-y-6">
            <section className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="font-bold">Applicant context</h2><div className="mt-5 grid gap-5 sm:grid-cols-2"><Info icon={<Mail/>} label="Email" value={application.email}/><Info icon={<Phone/>} label="Phone" value={application.phone}/><Info icon={<FileText/>} label="Passport" value={application.passportNumber}/><Info icon={<MapPin/>} label="Destination" value={`${application.destinationCountry} · ${application.visaType}`}/></div></section>
            <section className="rounded-2xl border bg-white p-6 shadow-sm"><h2 className="font-bold">Internal notes</h2><Textarea className="mt-4 min-h-28" value={application.notes} onChange={(event) => setApplication({ ...application, notes: event.target.value })}/></section>
            <VisaChecklist applicationId={id} onProgressChanged={() => void load()}/>
        </div><aside className="h-fit rounded-2xl border bg-white p-6 shadow-sm"><div className="flex items-center gap-2"><CheckCircle2 className="size-5 text-blue-600"/><h2 className="font-bold">Operational state</h2></div><div className="mt-5 space-y-4"><div><p className="text-xs text-slate-500">Application stage</p><Badge className="mt-1 capitalize">{application.status.replaceAll("_", " ")}</Badge></div><div><div className="flex justify-between text-xs"><span>Document readiness</span><b>{application.progress}%</b></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{ width: `${application.progress}%` }}/></div><p className="mt-1 text-xs capitalize text-slate-500">{application.documentStatus}</p></div><div className="border-t pt-4"><p className="text-xs text-slate-500">Customer visibility</p><div className="mt-2 flex items-center justify-between"><span className="flex items-center gap-2 text-sm">{application.customerVisible ? <Eye className="size-4"/> : <EyeOff className="size-4"/>}{application.customerVisible ? "Published" : "Internal only"}</span><Button size="sm" variant="outline" onClick={() => void run(application.customerVisible ? "unpublish" : "publish")}>{application.customerVisible ? "Unpublish" : "Publish"}</Button></div></div><div className="border-t pt-4"><p className="mb-2 text-xs text-slate-500">Valid next actions</p><div className="space-y-2">{(lifecycleActions[application.status] ?? []).map((action) => <Button key={action.command} className="w-full" variant="outline" onClick={() => void run(action.command)}>{action.label}</Button>)}{!lifecycleActions[application.status]?.length && <p className="text-xs text-slate-500">No lifecycle action available.</p>}</div></div>{application.submittedAt && <div className="border-t pt-4"><p className="text-xs text-slate-500">Submission recorded</p><p className="mt-1 text-sm">{application.submittedAt}</p></div>}</div></aside></div>
    </div></main>;
}
function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) { return <div className="flex gap-3"><span className="mt-0.5 text-slate-400 [&>svg]:size-5">{icon}</span><div><p className="text-xs text-slate-500">{label}</p><p className="font-medium">{value}</p></div></div>; }
export default function VisaApplicationPage() { return <Suspense fallback={<AdminSkeleton variant="detail" label="Loading visa application"/>}><VisaApplicationDetails/></Suspense>; }
