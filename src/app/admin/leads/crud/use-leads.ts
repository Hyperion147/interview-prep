"use client";

import { adminRequest as fetch } from "@/lib/crm/admin-request";

import { useEffect, useReducer } from "react";
import type { Lead, LeadDraft } from "./types";

type LeadRow = Omit<Lead, "estimatedValue" | "nextFollowUpAt" | "notes"> & {
    estimatedValue: string | null;
    nextFollowUpAt: string | null;
    notes: string | null;
};

type Action =
    | { type: "hydrate"; payload: Lead[] }
    | { type: "create"; payload: Lead }
    | { type: "update"; payload: Lead }
    | { type: "delete"; id: string };

function normalizeLead(row: LeadRow): Lead {
    return {
        ...row,
        estimatedValue: Number(row.estimatedValue),
        nextFollowUpAt: row.nextFollowUpAt?.slice(0, 10) ?? "",
        notes: row.notes ?? "",
        handoffRequired: row.handoffRequired ?? false,
        aiPriority: row.aiPriority ?? null,
        unreadWhatsApp: Number(row.unreadWhatsApp ?? 0),
        lastWhatsAppMessage: row.lastWhatsAppMessage ?? null,
        whatsappDeliveryFailed: row.whatsappDeliveryFailed ?? false,
        tripStage: row.tripStage ?? null,
        proposalRevision: row.proposalRevision ?? null,
        acceptedRevision: row.acceptedRevision ?? null,
        pendingSalesTasks: Number(row.pendingSalesTasks ?? 0),
        pendingOperationalTasks: Number(row.pendingOperationalTasks ?? 0),
    };
}

function reducer(state: Lead[], action: Action): Lead[] {
    if (action.type === "hydrate") return action.payload;
    if (action.type === "create") return [action.payload, ...state];
    if (action.type === "update")
        return state.map((lead) =>
            lead.id === action.payload.id ? action.payload : lead,
        );
    return state.filter((lead) => lead.id !== action.id);
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
    const response = await fetch(url, init);
    if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? "Request failed");
    }
    return response.json();
}

export function useLeads() {
    const [leads, dispatch] = useReducer(reducer, []);
    async function refreshLead(id: string) {
        const response = await fetch(`/api/leads/${id}`);
        if (!response.ok) return;
        dispatch({ type: "update", payload: normalizeLead(await response.json()) });
    }
    useEffect(() => {
        let active = true;
        fetch("/api/leads")
            .then((response) => {
                if (!response.ok) throw new Error("Failed to load leads");
                return response.json();
            })
            .then((rows: LeadRow[]) => {
                if (!active) return;
                dispatch({
                    type: "hydrate",
                    payload: rows.map(normalizeLead),
                });
            })
            .catch((error) => console.error(error));
        return () => {
            active = false;
        };
    }, []);
    return {
        leads,
        createLead: async (draft: LeadDraft, includeFinance = true) => {
            const payload: Partial<LeadDraft> = { ...draft };
            if (!includeFinance) delete payload.estimatedValue;
            const created = await request<LeadRow>("/api/leads", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            dispatch({ type: "create", payload: normalizeLead(created) });
        },
        updateLead: async (id: string, draft: LeadDraft, includeFinance = true) => {
            const current = leads.find((lead) => lead.id === id);
            if (!current) throw new Error("Lead no longer exists");
            const { status: _status, ...editable } = draft;
            void _status;
            const payload: Partial<LeadDraft> = { ...editable };
            if (!includeFinance) delete payload.estimatedValue;
            const response = await fetch(`/api/leads/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ ...payload, expectedVersion: current.version }),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                if (response.status === 409) await refreshLead(id);
                throw new Error(data?.error ?? "Request failed");
            }
            const updated = (await response.json()) as LeadRow;
            dispatch({ type: "update", payload: normalizeLead(updated) });
        },
        commandLead: async (
            lead: Lead,
            command: "mark_contacted" | "qualify" | "close_lost" | "reopen",
            reason?: string,
        ) => {
            const response = await fetch(`/api/leads/${lead.id}/commands`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ command, expectedVersion: lead.version, ...(reason ? { reason } : {}) }),
            });
            if (!response.ok) {
                const data = await response.json().catch(() => null);
                if (response.status === 409) await refreshLead(lead.id);
                throw new Error(data?.error ?? "Request failed");
            }
            const updated = (await response.json()) as LeadRow;
            dispatch({ type: "update", payload: normalizeLead(updated) });
        },
        deleteLead: async (id: string) => {
            await request(`/api/leads/${id}`, { method: "DELETE" });
            dispatch({ type: "delete", id });
        },
    };
}
