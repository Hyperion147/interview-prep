import { ZodError, type ZodType } from "zod";

export type ApiErrorCode =
    | "VALIDATION_ERROR"
    | "AUTHENTICATION_REQUIRED"
    | "FORBIDDEN"
    | "NOT_FOUND"
    | "CONFLICT"
    | "BUSINESS_RULE_VIOLATION"
    | "UPSTREAM_ERROR"
    | "INTERNAL_ERROR";

export function apiError(
    error: string,
    code: ApiErrorCode,
    status: number,
    fieldErrors?: Record<string, string[]>,
) {
    return Response.json(
        { error, code, ...(fieldErrors ? { fieldErrors } : {}) },
        { status },
    );
}

export function validationError(error: ZodError) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of error.issues) {
        const key = issue.path.join(".") || "request";
        (fieldErrors[key] ??= []).push(issue.message);
    }
    return apiError("Invalid request", "VALIDATION_ERROR", 400, fieldErrors);
}

export async function parseJson<T>(request: Request, schema: ZodType<T>) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return { ok: false as const, response: apiError("Malformed JSON", "VALIDATION_ERROR", 400) };
    }
    const result = schema.safeParse(body);
    return result.success
        ? { ok: true as const, data: result.data }
        : { ok: false as const, response: validationError(result.error) };
}

export function parseValue<T>(value: unknown, schema: ZodType<T>) {
    const result = schema.safeParse(value);
    return result.success
        ? { ok: true as const, data: result.data }
        : { ok: false as const, response: validationError(result.error) };
}
