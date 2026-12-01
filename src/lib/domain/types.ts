import type { StaffIdentity } from "@/lib/auth/authorization";

export type CommandContext = {
    actor: StaffIdentity;
    correlationId?: string;
};
