"use client";

import { useState } from "react";
import { ArrowRight, LoaderCircle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type CommandDialogResult =
    | { ok: true }
    | { ok: false; error: string; conflict?: boolean; referenceId?: string };

export type CommandInput = {
    label: string;
    placeholder?: string;
    required?: boolean;
    minimumLength?: number;
};

export function validateCommandValue(input: CommandInput | undefined, value: string) {
    if (!input) return null;
    const trimmed = value.trim();
    if (input.required && !trimmed) return `${input.label} is required.`;
    if (input.minimumLength && trimmed.length < input.minimumLength) {
        return `${input.label} must be at least ${input.minimumLength} characters.`;
    }
    return null;
}

export function CommandDialog({
    open,
    onOpenChange,
    title,
    description,
    currentState,
    targetState,
    consequences = [],
    input,
    confirmLabel = "Confirm",
    destructive = false,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    currentState?: string;
    targetState?: string;
    consequences?: string[];
    input?: CommandInput;
    confirmLabel?: string;
    destructive?: boolean;
    onConfirm: (value: string) => Promise<CommandDialogResult>;
}) {
    const [value, setValue] = useState("");
    const [pending, setPending] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const [result, setResult] = useState<Extract<CommandDialogResult, { ok: false }> | null>(null);

    function changeOpen(nextOpen: boolean) {
        if (pending) return;
        if (!nextOpen) {
            setValue("");
            setValidationError(null);
            setResult(null);
        }
        onOpenChange(nextOpen);
    }

    async function submit() {
        const validation = validateCommandValue(input, value);
        setValidationError(validation);
        setResult(null);
        if (validation) return;
        setPending(true);
        const next = await onConfirm(value.trim()).catch((): CommandDialogResult => ({
            ok: false,
            error: "The command could not be completed. Try again.",
        }));
        setPending(false);
        if (next.ok) {
            changeOpen(false);
            return;
        }
        setResult(next);
    }

    return (
        <Dialog open={open} onOpenChange={changeOpen}>
            <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                {currentState && targetState && (
                    <div className="flex items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                        <span className="font-medium">{currentState}</span>
                        <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
                        <span className="font-semibold">{targetState}</span>
                    </div>
                )}
                {consequences.length > 0 && (
                    <div>
                        <p className="text-xs font-semibold text-foreground">What happens next</p>
                        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm text-muted-foreground">
                            {consequences.map((consequence) => (
                                <li key={consequence}>{consequence}</li>
                            ))}
                        </ul>
                    </div>
                )}
                {input && (
                    <div className="space-y-1.5">
                        <Label htmlFor="command-dialog-input" className="text-xs">
                            {input.label}
                        </Label>
                        <Textarea
                            id="command-dialog-input"
                            value={value}
                            onChange={(event) => setValue(event.target.value)}
                            placeholder={input.placeholder}
                            aria-invalid={Boolean(validationError)}
                            aria-describedby={validationError ? "command-dialog-validation" : undefined}
                            disabled={pending}
                            autoFocus
                        />
                        {validationError && (
                            <p id="command-dialog-validation" role="alert" className="text-xs text-destructive">
                                {validationError}
                            </p>
                        )}
                    </div>
                )}
                {result && (
                    <Alert variant="destructive">
                        {result.conflict ? <RefreshCw /> : null}
                        <AlertTitle>{result.conflict ? "Record changed" : "Command failed"}</AlertTitle>
                        <AlertDescription>
                            {result.error}
                            {result.conflict && (
                                <p className="mt-1">Close this dialog, review the latest record, and try again. The command was not retried.</p>
                            )}
                            {result.referenceId && <p className="mt-1 text-xs">Reference: {result.referenceId}</p>}
                        </AlertDescription>
                    </Alert>
                )}
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={() => changeOpen(false)} disabled={pending}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant={destructive ? "destructive" : "default"}
                        onClick={submit}
                        disabled={pending}
                        aria-busy={pending}
                    >
                        {pending && <LoaderCircle className="animate-spin" />}
                        {pending ? "Working…" : confirmLabel}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
