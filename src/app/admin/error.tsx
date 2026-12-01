"use client";

import Link from "next/link";
import { ErrorState } from "@/components/shared/error-state";
import { Button } from "@/components/ui/button";

export default function AdminError({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    return (
        <main className="grid min-h-[calc(100svh-3rem)] place-items-center p-4 sm:p-6">
            <div className="w-full max-w-xl space-y-3">
                <ErrorState
                    title="This workspace could not load"
                    description="No customer or staff data is shown. Try loading the workspace again."
                    referenceId={error.digest}
                    onRetry={reset}
                />
                <Button nativeButton={false} render={<Link href="/admin" />} variant="ghost">
                    Return to overview
                </Button>
            </div>
        </main>
    );
}
