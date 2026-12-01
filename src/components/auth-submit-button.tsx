"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AuthSubmitButton({
    children,
    pendingText,
    disabled,
    ...props
}: React.ComponentProps<typeof Button> & { pendingText: string }) {
    const { pending } = useFormStatus();

    return (
        <Button
            {...props}
            aria-busy={pending}
            disabled={disabled || pending}
        >
            {pending ? (
                <>
                    <LoaderCircle className="animate-spin" />
                    {pendingText}
                </>
            ) : (
                children
            )}
        </Button>
    );
}
