"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, CircleAlert, FileCheck2, Plus } from "lucide-react";
import { toast } from "sonner";
import { adminRequest } from "@/lib/crm/admin-request";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type ChecklistItem = { id: string; label: string; required: boolean; status: "missing" | "uploaded" | "under_review" | "approved" | "rejected" | "not_required"; rejectionReason: string | null; dueAt: string | null; reviewedAt: string | null; version: number };
type Readiness = { required: number; approved: number; missing: number; rejected: number; awaitingReview: number; progress: number; readyForReview: boolean; readyForSubmission: boolean; blockers: string[] };
type Workspace = { items: ChecklistItem[]; readiness: Readiness; applicationVersion: number; activity: { id: string; command: string; reason: string | null; createdAt: string }[] };

function nextActions(item: ChecklistItem) {
    if (item.status === "missing" || item.status === "rejected") return [{ command: "record_received", label: "Record received" }];
    if (item.status === "uploaded") return [{ command: "begin_review", label: "Begin review" }];
    if (item.status === "under_review") return [{ command: "approve", label: "Approve" }, { command: "reject", label: "Reject" }];
    if (item.status === "approved") return [{ command: "request_replacement", label: "Request replacement" }];
    return [];
}

export function VisaChecklist({ applicationId, onProgressChanged }: { applicationId: string; onProgressChanged?: () => void }) {
    const [workspace, setWorkspace] = useState<Workspace | null>(null);
    const [adding, setAdding] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const load = useCallback(async (signal?: AbortSignal) => {
        const response = await adminRequest(`/api/visas/${applicationId}/workflow`, { signal });
        if (!response.ok) throw new Error("Could not load document readiness");
        setWorkspace(await response.json());
    }, [applicationId]);
    useEffect(() => {
        const controller = new AbortController();
        void Promise.resolve().then(() => load(controller.signal)).catch((error) => { if (!controller.signal.aborted) toast.error(error.message); });
        return () => controller.abort("Visa checklist cleanup");
    }, [load]);
    async function add(formData: FormData) {
        const response = await adminRequest(`/api/visas/${applicationId}/workflow`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: String(formData.get("label") ?? ""), required: true, dueAt: String(formData.get("dueAt") ?? "") || null }) });
        if (!response.ok) { toast.error((await response.json().catch(() => null))?.error ?? "Could not add requirement"); return; }
        setAdding(false); await load(); onProgressChanged?.(); toast.success("Requirement added");
    }
    async function run(item: ChecklistItem, command: string) {
        let reason: string | undefined;
        if (["reject", "request_replacement"].includes(command)) {
            reason = window.prompt(command === "reject" ? "Why is this document rejected?" : "Why is a replacement required?")?.trim();
            if (!reason) return;
        }
        setBusy(item.id);
        const response = await adminRequest(`/api/visas/${applicationId}/workflow`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId: item.id, command, expectedVersion: item.version, reason }) });
        setBusy(null);
        if (!response.ok) return toast.error((await response.json().catch(() => null))?.error ?? "Could not review document");
        await load(); onProgressChanged?.(); toast.success("Document workflow updated");
    }
    const readiness = workspace?.readiness;
    return <section className="rounded-2xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.15em] text-indigo-600">Document readiness</p><h2 className="mt-1 font-bold">Required document review</h2><p className="mt-1 text-xs text-slate-500">Approved required items determine readiness; they never submit or approve the visa.</p></div><Button size="sm" variant="outline" onClick={() => setAdding((value) => !value)}><Plus className="size-4"/>Add requirement</Button></div>
        {readiness && <div className="mt-4 grid gap-3 sm:grid-cols-4"><Metric label="Approved" value={`${readiness.approved}/${readiness.required}`}/><Metric label="Awaiting review" value={readiness.awaitingReview}/><Metric label="Missing" value={readiness.missing}/><Metric label="Rejected" value={readiness.rejected}/></div>}
        {readiness && <div className="mt-4"><div className="flex justify-between text-xs"><span>Readiness</span><b>{readiness.progress}%</b></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600" style={{ width: `${readiness.progress}%` }}/></div>{readiness.blockers.length > 0 && <ul className="mt-3 space-y-1 text-xs text-amber-700">{readiness.blockers.map((blocker) => <li key={blocker}>• {blocker}</li>)}</ul>}</div>}
        {adding && <form action={add} className="mt-4 grid gap-2 rounded-xl border bg-slate-50 p-3 sm:grid-cols-[1fr_180px_auto]"><Input name="label" required placeholder="Document requirement"/><Input name="dueAt" type="date"/><Button type="submit">Add</Button></form>}
        <div className="mt-4 divide-y rounded-xl border">{!workspace ? <div className="h-40 animate-pulse bg-slate-100"/> : workspace.items.length ? workspace.items.map((item) => <div key={item.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"><div className="flex min-w-0 gap-3"><div className={`grid size-9 shrink-0 place-items-center rounded-lg ${item.status === "approved" ? "bg-emerald-50 text-emerald-600" : item.status === "rejected" ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}>{item.status === "approved" ? <CheckCircle2 className="size-4"/> : item.status === "rejected" ? <CircleAlert className="size-4"/> : <FileCheck2 className="size-4"/>}</div><div><p className="text-sm font-semibold">{item.label}</p><div className="mt-1 flex flex-wrap gap-2"><Badge variant="outline" className="text-[10px]">{item.required ? "Required" : "Optional"}</Badge><Badge variant="secondary" className="text-[10px] capitalize">{item.status.replaceAll("_", " ")}</Badge>{item.dueAt && <span className="flex items-center gap-1 text-[10px] text-slate-500"><CalendarClock className="size-3"/>Due {new Date(item.dueAt).toLocaleDateString("en-IN")}</span>}</div>{item.rejectionReason && <p className="mt-1 text-xs text-rose-600">Customer action: {item.rejectionReason}</p>}</div></div><div className="flex flex-wrap gap-2">{nextActions(item).map((action) => <Button key={action.command} size="sm" variant={action.command === "approve" ? "default" : "outline"} disabled={busy === item.id} onClick={() => void run(item, action.command)}>{action.label}</Button>)}</div></div>) : <p className="p-6 text-center text-sm text-slate-500">No requirements configured. An empty checklist is not ready.</p>}</div>
        {workspace && <div className="mt-5 border-t pt-5"><h3 className="text-sm font-semibold">Recent application activity</h3>{workspace.activity.length ? <div className="mt-3 space-y-2">{workspace.activity.map((event) => <div key={event.id} className="flex justify-between gap-4 text-xs"><div><span className="font-medium capitalize">{event.command.replaceAll("_", " ")}</span>{event.reason && <p className="text-slate-500">{event.reason}</p>}</div><time className="shrink-0 text-slate-400">{new Date(event.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time></div>)}</div> : <p className="mt-2 text-xs text-slate-500">No lifecycle activity recorded yet.</p>}</div>}
    </section>;
}
function Metric({ label, value }: { label: string; value: string | number }) { return <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-bold">{value}</p></div>; }
