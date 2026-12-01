import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function LoadingRows({
    count = 5,
    kind = "list",
    className,
    label = "Loading records",
}: {
    count?: number;
    kind?: "table" | "list" | "record-header" | "detail";
    className?: string;
    label?: string;
}) {
    if (kind === "record-header") {
        return (
            <div className={cn("space-y-2 p-5", className)} role="status" aria-label={label}>
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-7 w-64 max-w-full" />
                <Skeleton className="h-4 w-96 max-w-full" />
            </div>
        );
    }
    if (kind === "detail") {
        return (
            <div className={cn("space-y-4 p-5", className)} role="status" aria-label={label}>
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-40 w-full" />
                <Skeleton className="h-28 w-full" />
            </div>
        );
    }
    return (
        <div className={cn("divide-y divide-border", className)} role="status" aria-label={label}>
            {Array.from({ length: count }, (_, index) => (
                <div
                    className={cn(
                        "flex items-center gap-3 px-4",
                        kind === "table" ? "h-12" : "min-h-16 py-3",
                    )}
                    key={index}
                >
                    {kind === "list" && <Skeleton className="size-9 shrink-0 rounded-lg" />}
                    <div className="min-w-0 flex-1 space-y-2">
                        <Skeleton className="h-3.5 w-2/5" />
                        <Skeleton className="h-3 w-3/5" />
                    </div>
                    <Skeleton className="h-5 w-16 rounded-full" />
                </div>
            ))}
            <span className="sr-only">{label}</span>
        </div>
    );
}
