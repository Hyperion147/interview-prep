import Link from "next/link";
import { History } from "lucide-react";
import { cn } from "@/lib/utils";

export type ActivityTimelineItem = {
    id: string;
    action: string;
    timestamp: Date | string;
    actor?: string | null;
    stateChange?: string | null;
    reason?: string | null;
    relatedRecord?: { label: string; href: string } | null;
};

export function ActivityTimeline({
    items,
    emptyLabel = "No activity has been recorded yet.",
    className,
}: {
    items: ActivityTimelineItem[];
    emptyLabel?: string;
    className?: string;
}) {
    if (!items.length) {
        return <p className={cn("text-sm text-muted-foreground", className)}>{emptyLabel}</p>;
    }
    return (
        <ol className={cn("space-y-0", className)}>
            {items.map((item, index) => (
                <li className="relative grid grid-cols-[20px_1fr] gap-3 pb-5 last:pb-0" key={item.id}>
                    {index < items.length - 1 && (
                        <span className="absolute left-[9px] top-5 h-[calc(100%-12px)] w-px bg-border" aria-hidden="true" />
                    )}
                    <span className="relative z-10 mt-0.5 grid size-5 place-items-center rounded-full border bg-background text-muted-foreground">
                        <History className="size-3" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <p className="text-sm font-medium text-foreground">{item.action}</p>
                            <time className="text-xs text-muted-foreground" dateTime={new Date(item.timestamp).toISOString()}>
                                {new Date(item.timestamp).toLocaleString("en-IN", {
                                    dateStyle: "medium",
                                    timeStyle: "short",
                                })}
                            </time>
                        </div>
                        {(item.actor || item.stateChange) && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {[item.actor, item.stateChange].filter(Boolean).join(" · ")}
                            </p>
                        )}
                        {item.reason && <p className="mt-1 text-sm text-muted-foreground">{item.reason}</p>}
                        {item.relatedRecord && (
                            <Link className="mt-1 inline-flex text-xs font-medium text-primary hover:underline" href={item.relatedRecord.href}>
                                {item.relatedRecord.label}
                            </Link>
                        )}
                    </div>
                </li>
            ))}
        </ol>
    );
}
