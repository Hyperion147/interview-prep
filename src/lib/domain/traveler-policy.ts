export type TravelerGroupState = "prospect" | "active" | "completed" | "cancelled";
export type TravelerGroupLifecycleCommand = "activate" | "complete" | "archive" | "restore";
export function nextTravelerGroupState(state: TravelerGroupState, command: TravelerGroupLifecycleCommand): TravelerGroupState | null {
    if (command === "activate" && state === "prospect") return "active";
    if (command === "complete" && state === "active") return "completed";
    if (command === "archive" && ["prospect", "completed"].includes(state)) return "cancelled";
    if (command === "restore" && state === "cancelled") return "prospect";
    return null;
}
