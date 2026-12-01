export type FollowUpState = "scheduled" | "completed" | "cancelled" | "missed";
export type FollowUpCommandName = "complete" | "cancel" | "reopen" | "reschedule";

const allowed: Record<FollowUpCommandName, readonly FollowUpState[]> = {
    complete: ["scheduled", "missed"],
    cancel: ["scheduled", "missed"],
    reopen: ["completed", "cancelled", "missed"],
    reschedule: ["scheduled", "missed"],
};

export function canTransitionFollowUp(current: FollowUpState, command: FollowUpCommandName) {
    return allowed[command].includes(current);
}
