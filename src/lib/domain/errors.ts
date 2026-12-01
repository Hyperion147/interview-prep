export class DomainCommandError extends Error {
    constructor(
        message: string,
        readonly code: "NOT_FOUND" | "CONFLICT" | "STALE_VERSION" | "BUSINESS_RULE_VIOLATION",
        readonly status: 404 | 409 | 422,
    ) {
        super(message);
        this.name = "DomainCommandError";
    }
}

export function domainErrorResponse(error: unknown) {
    if (error instanceof DomainCommandError)
        return Response.json({ error: error.message, code: error.code }, { status: error.status });
    throw error;
}
