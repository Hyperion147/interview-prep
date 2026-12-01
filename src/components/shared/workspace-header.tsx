"use client";

import { Fragment } from "react";
import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type WorkspaceBreadcrumb = { label: string; href?: string };
export type WorkspaceOverflowAction = {
    label: string;
    onSelect: () => void;
    destructive?: boolean;
    disabled?: boolean;
};

export function WorkspaceHeader({
    title,
    description,
    breadcrumbs = [],
    status,
    primaryAction,
    secondaryActions,
    overflowActions = [],
    className,
}: {
    title: string;
    description?: string;
    breadcrumbs?: WorkspaceBreadcrumb[];
    status?: React.ReactNode;
    primaryAction?: React.ReactNode;
    secondaryActions?: React.ReactNode;
    overflowActions?: WorkspaceOverflowAction[];
    className?: string;
}) {
    return (
        <header
            className={cn(
                "border-b border-border bg-background px-4 py-5 sm:px-6 lg:px-7",
                className,
            )}
        >
            {breadcrumbs.length > 0 && (
                <Breadcrumb className="mb-2">
                    <BreadcrumbList className="text-xs">
                        {breadcrumbs.map((item, index) => (
                            <Fragment key={`${item.label}-${index}`}>
                                {index > 0 && <BreadcrumbSeparator />}
                                <BreadcrumbItem>
                                    {item.href ? (
                                        <BreadcrumbLink render={<Link href={item.href} />}>
                                            {item.label}
                                        </BreadcrumbLink>
                                    ) : (
                                        <BreadcrumbPage>{item.label}</BreadcrumbPage>
                                    )}
                                </BreadcrumbItem>
                            </Fragment>
                        ))}
                    </BreadcrumbList>
                </Breadcrumb>
            )}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">
                            {title}
                        </h1>
                        {status}
                    </div>
                    {description && (
                        <p className="mt-1 max-w-3xl text-sm leading-[1.3125rem] text-muted-foreground">
                            {description}
                        </p>
                    )}
                </div>
                {(primaryAction || secondaryActions || overflowActions.length > 0) && (
                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
                        {secondaryActions}
                        {primaryAction}
                        {overflowActions.length > 0 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger
                                    nativeButton
                                    render={
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            aria-label="More actions"
                                        />
                                    }
                                >
                                    <MoreHorizontal />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-48">
                                    {overflowActions.map((action) => (
                                        <DropdownMenuItem
                                            key={action.label}
                                            disabled={action.disabled}
                                            variant={action.destructive ? "destructive" : "default"}
                                            onClick={action.onSelect}
                                        >
                                            {action.label}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                    </div>
                )}
            </div>
        </header>
    );
}
