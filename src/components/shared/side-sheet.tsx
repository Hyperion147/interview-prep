"use client";

import { ScrollArea } from "@/components/ui/scroll-area";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function SideSheet({
    open,
    onOpenChange,
    title,
    description,
    children,
    footer,
    className,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description?: string;
    children: React.ReactNode;
    footer?: React.ReactNode;
    className?: string;
}) {
    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className={cn("w-full gap-0 sm:max-w-xl", className)}>
                <SheetHeader className="border-b px-5 py-4 pr-12">
                    <SheetTitle>{title}</SheetTitle>
                    {description && <SheetDescription>{description}</SheetDescription>}
                </SheetHeader>
                <ScrollArea className="min-h-0 flex-1">
                    {children}
                </ScrollArea>
                {footer && <SheetFooter className="border-t bg-muted/30">{footer}</SheetFooter>}
            </SheetContent>
        </Sheet>
    );
}
