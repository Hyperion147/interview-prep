import type { ReviewState } from "./visa-policy";

export type ReadinessItem = { required: boolean; status: ReviewState };
export function calculateVisaReadiness(items: readonly ReadinessItem[]) {
    const applicable = items.filter((item) => item.required && item.status !== "not_required");
    const count = (status: ReviewState) => applicable.filter((item) => item.status === status).length;
    const approved = count("approved");
    const missing = count("missing");
    const rejected = count("rejected");
    const awaitingReview = count("uploaded") + count("under_review");
    const total = applicable.length;
    const progress = total === 0 ? 0 : Math.round((approved / total) * 100);
    const readyForReview = total > 0 && missing === 0 && rejected === 0;
    const readyForSubmission = total > 0 && approved === total;
    return {
        required: total,
        approved,
        missing,
        rejected,
        awaitingReview,
        progress,
        readyForReview,
        readyForSubmission,
        blockers: [
            ...(missing ? [`${missing} required document${missing === 1 ? "" : "s"} missing`] : []),
            ...(rejected ? [`${rejected} required document${rejected === 1 ? "" : "s"} rejected`] : []),
            ...(awaitingReview ? [`${awaitingReview} document${awaitingReview === 1 ? "" : "s"} awaiting review`] : []),
            ...(total === 0 ? ["No document requirements configured"] : []),
        ],
        documentStatus: readyForSubmission ? "verified" as const : approved > 0 || awaitingReview > 0 || rejected > 0 ? "partial" as const : "pending" as const,
    };
}
