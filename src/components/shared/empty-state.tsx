import type { LucideIcon } from "lucide-react";
import {
    CheckCircle2,
    CircleDashed,
    LockKeyhole,
    SearchX,
    Unplug,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type EmptyStateKind =
    | "no-records"
    | "no-results"
    | "all-caught-up"
    | "missing-prerequisite"
    | "permission-limited";

const icons: Record<EmptyStateKind, LucideIcon> = {
    "no-records": CircleDashed,
    "no-results": SearchX,
    "all-caught-up": CheckCircle2,
    "missing-prerequisite": Unplug,
    "permission-limited": LockKeyhole,
};

export function EmptyState({
    title,
    description,
    kind = "no-records",
    icon,
    action,
    className,
}: {
    title: string;
    description?: string;
    kind?: EmptyStateKind;
    icon?: LucideIcon;
    action?: React.ReactNode;
    className?: string;
}) {
    const Icon = icon ?? icons[kind];
    return (
        <div
            className={cn(
                "flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background px-5 py-10 text-center",
                className,
            )}
            data-empty-kind={kind}
        >
            <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Icon className="size-4" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-sm font-semibold text-foreground">{title}</h2>
            {description && (
                <p className="mt-1 max-w-md text-sm text-muted-foreground">
                    {description}
                </p>
            )}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}
