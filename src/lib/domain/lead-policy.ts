export type LeadState = "new" | "contacted" | "qualified" | "proposal_sent" | "won" | "lost";
export type LeadCommandName = "mark_contacted" | "qualify" | "close_lost" | "reopen" | "proposal_created" | "booking_confirmed";

const transitions: Record<LeadCommandName, Partial<Record<LeadState, LeadState>>> = {
    mark_contacted: { new: "contacted" },
    qualify: { contacted: "qualified" },
    close_lost: { new: "lost", contacted: "lost", qualified: "lost", proposal_sent: "lost" },
    reopen: { lost: "new" },
    proposal_created: { qualified: "proposal_sent" },
    booking_confirmed: { proposal_sent: "won" },
};

export function nextLeadState(current: LeadState, command: LeadCommandName) {
    return transitions[command][current] ?? null;
}
