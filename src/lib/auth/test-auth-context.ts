import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

export type SyntheticAuthSession = {
    authUserId?: string;
    email?: string;
    emailConfirmed?: boolean;
};

const storage = new AsyncLocalStorage<SyntheticAuthSession | null>();

/**
 * Test-process-only authentication claims. There is deliberately no HTTP,
 * cookie, header, or environment-variable adapter for this context.
 */
export function runWithSyntheticAuth<T>(
    session: SyntheticAuthSession | null,
    operation: () => T,
) {
    if (process.env.NODE_ENV !== "test")
        throw new Error("Synthetic authentication is available only to the test runner");
    return storage.run(session, operation);
}

export function getSyntheticAuthSession() {
    if (process.env.NODE_ENV !== "test") return undefined;
    return storage.getStore();
}
