import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ErrorState({
    title = "Something went wrong",
    description,
    referenceId,
    onRetry,
    retryLabel = "Try again",
    permissionLimited = false,
    className,
}: {
    title?: string;
    description: string;
    referenceId?: string;
    onRetry?: () => void;
    retryLabel?: string;
    permissionLimited?: boolean;
    className?: string;
}) {
    return (
        <Alert
            variant={permissionLimited ? "default" : "destructive"}
            className={cn("max-w-xl p-4", className)}
        >
            <CircleAlert aria-hidden="true" />
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>
                <p>{description}</p>
                {referenceId && (
                    <p className="mt-1 text-xs">Reference: {referenceId}</p>
                )}
                {onRetry && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="mt-3"
                        onClick={onRetry}
                    >
                        {retryLabel}
                    </Button>
                )}
            </AlertDescription>
        </Alert>
    );
}
