import { cn } from "@/lib/utils";
import { WorkspaceHeader } from "@/components/shared/workspace-header";

export type AdminPageVariant = "standard" | "detail" | "workspace";

export function AdminPage({
    title,
    description,
    primaryAction,
    secondaryActions,
    variant = "standard",
    children,
    className,
    contentClassName,
    hideHeader = false,
}: {
    title: string;
    description?: string;
    primaryAction?: React.ReactNode;
    secondaryActions?: React.ReactNode;
    variant?: AdminPageVariant;
    children: React.ReactNode;
    className?: string;
    contentClassName?: string;
    hideHeader?: boolean;
}) {
    if (variant === "workspace") {
        return (
            <main
                data-admin-page="workspace"
                className={cn(
                    "flex h-[calc(100dvh-3rem)] min-h-0 min-w-0 flex-col overflow-hidden bg-background text-foreground",
                    className,
                )}
            >
                {hideHeader ? (
                    <h1 className="sr-only">{title}</h1>
                ) : (
                    <div className="shrink-0 px-4 pt-4 sm:pt-6">
                        <WorkspaceHeader
                            title={title}
                            description={description}
                            primaryAction={primaryAction}
                            secondaryActions={secondaryActions}
                        />
                    </div>
                )}
                <div className={cn("min-h-0 min-w-0 flex-1", contentClassName)}>
                    {children}
                </div>
            </main>
        );
    }

    return (
        <main
            data-admin-page={variant}
            className={cn("min-h-[calc(100svh-3rem)] bg-background text-foreground", className)}
        >
            <div className="mx-auto w-full max-w-[96rem] px-4 py-6">
                <WorkspaceHeader
                    title={title}
                    description={description}
                    primaryAction={primaryAction}
                    secondaryActions={secondaryActions}
                />
                <div className={cn("mt-6 min-w-0 space-y-6", contentClassName)}>
                    {children}
                </div>
            </div>
        </main>
    );
}
