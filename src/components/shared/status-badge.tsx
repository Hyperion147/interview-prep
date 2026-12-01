import { Badge, type badgeVariants } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { VariantProps } from "class-variance-authority";

export type StatusDomain =
    | "lead"
    | "follow-up"
    | "trip"
    | "visa"
    | "document"
    | "publication"
    | "message"
    | "staff"
    | "ai";

type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;
export type StatusPresentation = { label: string; tone: BadgeTone };

const presentations: Record<StatusDomain, Record<string, StatusPresentation>> = {
    lead: {
        new: { label: "New", tone: "information" },
        contacted: { label: "Contacted", tone: "warning" },
        qualified: { label: "Qualified", tone: "ai" },
        proposal_sent: { label: "Proposal sent", tone: "information" },
        won: { label: "Won", tone: "success" },
        lost: { label: "Lost", tone: "critical" },
    },
    "follow-up": {
        scheduled: { label: "Scheduled", tone: "information" },
        completed: { label: "Completed", tone: "success" },
        cancelled: { label: "Cancelled", tone: "inactive" },
        missed: { label: "Missed", tone: "critical" },
    },
    trip: {
        proposed: { label: "Proposed", tone: "information" },
        accepted: { label: "Accepted", tone: "success" },
        booked: { label: "Booked in TravelDesk", tone: "success" },
        paid: { label: "Legacy paid flag", tone: "warning" },
    },
    visa: {
        draft: { label: "Draft", tone: "neutral" },
        processed: { label: "Legacy processed", tone: "warning" },
        published: { label: "Legacy published", tone: "warning" },
        document_collection: { label: "Collecting documents", tone: "warning" },
        internal_review: { label: "Internal review", tone: "ai" },
        ready_for_submission: { label: "Ready for submission", tone: "information" },
        submitted: { label: "Submitted", tone: "information" },
        awaiting_decision: { label: "Awaiting decision", tone: "warning" },
        approved: { label: "Approved", tone: "success" },
        rejected: { label: "Rejected", tone: "critical" },
        completed: { label: "Completed", tone: "success" },
    },
    document: {
        requested: { label: "Requested", tone: "warning" },
        missing: { label: "Missing", tone: "warning" },
        uploaded: { label: "Received", tone: "information" },
        under_review: { label: "Under review", tone: "ai" },
        approved: { label: "Approved", tone: "success" },
        verified: { label: "Verified", tone: "success" },
        rejected: { label: "Rejected", tone: "critical" },
        expired: { label: "Expired", tone: "critical" },
        not_required: { label: "Not required", tone: "inactive" },
        pending: { label: "Pending", tone: "warning" },
        partial: { label: "Partially ready", tone: "warning" },
        submitted: { label: "Submitted", tone: "information" },
    },
    publication: {
        draft: { label: "Draft", tone: "neutral" },
        active: { label: "Published", tone: "success" },
        inactive: { label: "Unpublished", tone: "inactive" },
        retired: { label: "Retired", tone: "critical" },
        published: { label: "Published", tone: "success" },
        hidden: { label: "Hidden", tone: "inactive" },
    },
    message: {
        received: { label: "Received", tone: "information" },
        queued: { label: "Queued", tone: "warning" },
        sent: { label: "Sent", tone: "information" },
        delivered: { label: "Delivered", tone: "success" },
        read: { label: "Read", tone: "success" },
        failed: { label: "Failed", tone: "critical" },
    },
    staff: {
        invited: { label: "Invited", tone: "warning" },
        active: { label: "Active", tone: "success" },
        suspended: { label: "Suspended", tone: "critical" },
    },
    ai: {
        suggestion: { label: "AI suggestion", tone: "ai" },
        ready: { label: "AI ready", tone: "ai" },
        failed: { label: "AI failed", tone: "critical" },
    },
};

function readableUnknown(value: string) {
    const normalized = value.trim().replaceAll("_", " ").replaceAll("-", " ");
    if (!normalized) return "Unknown";
    return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function getStatusPresentation(
    domain: StatusDomain,
    value: string,
): StatusPresentation {
    return presentations[domain][value] ?? {
        label: readableUnknown(value),
        tone: "neutral",
    };
}

export function StatusBadge({
    domain,
    value,
    className,
}: {
    domain: StatusDomain;
    value: string;
    className?: string;
}) {
    const presentation = getStatusPresentation(domain, value);
    return (
        <Badge
            variant={presentation.tone}
            className={cn("border border-transparent", className)}
            data-domain={domain}
            data-status={value}
        >
            {presentation.label}
        </Badge>
    );
}
