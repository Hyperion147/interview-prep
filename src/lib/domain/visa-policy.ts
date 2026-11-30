export type VisaState = "draft" | "processed" | "published" | "document_collection" | "internal_review" | "ready_for_submission" | "submitted" | "awaiting_decision" | "approved" | "rejected" | "completed";
export type VisaLifecycleCommand = "request_documents" | "begin_internal_review" | "mark_ready_for_submission" | "record_submission" | "record_approved" | "record_rejected" | "complete";

const transitions: Record<VisaLifecycleCommand, Partial<Record<VisaState, VisaState>>> = {
    request_documents: { draft: "document_collection", processed: "document_collection", published: "document_collection" },
    begin_internal_review: { document_collection: "internal_review", processed: "internal_review" },
    mark_ready_for_submission: { internal_review: "ready_for_submission" },
    record_submission: { ready_for_submission: "submitted" },
    record_approved: { submitted: "approved", awaiting_decision: "approved" },
    record_rejected: { submitted: "rejected", awaiting_decision: "rejected" },
    complete: { approved: "completed", rejected: "completed" },
};

export function nextVisaState(current: VisaState, command: VisaLifecycleCommand) {
    return transitions[command][current] ?? null;
}

export type ReviewState = "missing" | "uploaded" | "under_review" | "approved" | "rejected" | "not_required";
export type ReviewCommand = "record_received" | "begin_review" | "approve" | "reject" | "request_replacement";
const reviewTransitions: Record<ReviewCommand, Partial<Record<ReviewState, ReviewState>>> = {
    record_received: { missing: "uploaded", rejected: "uploaded" },
    begin_review: { uploaded: "under_review" },
    approve: { under_review: "approved" },
    reject: { under_review: "rejected" },
    request_replacement: { rejected: "missing", approved: "missing" },
};
export function nextReviewState(current: ReviewState, command: ReviewCommand) {
    return reviewTransitions[command][current] ?? null;
}

export type TravelerDocumentState = "requested" | "uploaded" | "under_review" | "approved" | "rejected" | "expired";
export type TravelerDocumentCommand = ReviewCommand | "expire";
export function nextTravelerDocumentState(current: TravelerDocumentState, command: TravelerDocumentCommand): TravelerDocumentState | null {
    if (command === "expire") return ["uploaded", "under_review", "approved"].includes(current) ? "expired" : null;
    if (command === "record_received") return ["requested", "rejected", "expired"].includes(current) ? "uploaded" : null;
    if (command === "request_replacement") return ["rejected", "approved", "expired"].includes(current) ? "requested" : null;
    if (command === "begin_review") return current === "uploaded" ? "under_review" : null;
    if (command === "approve") return current === "under_review" ? "approved" : null;
    if (command === "reject") return current === "under_review" ? "rejected" : null;
    return null;
}
