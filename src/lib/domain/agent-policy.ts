export type AgentState = "invited" | "active" | "suspended";
export type AgentLifecycleCommand = "activate" | "suspend" | "reactivate";
export function nextAgentState(state: AgentState, command: AgentLifecycleCommand): AgentState | null {
    if (command === "activate" && state === "invited") return "active";
    if (command === "suspend" && state === "active") return "suspended";
    if (command === "reactivate" && state === "suspended") return "active";
    return null;
}
