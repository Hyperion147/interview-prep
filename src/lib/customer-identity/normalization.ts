export type ContactType = "email" | "phone";

export type NormalizedContact = {
    type: ContactType;
    normalizedValue: string;
    displayValue: string;
};

export class ContactNormalizationError extends Error {
    constructor(message: string, readonly reason: "invalid" | "ambiguous") {
        super(message);
        this.name = "ContactNormalizationError";
    }
}

export function normalizeEmail(value: string): NormalizedContact {
    const displayValue = value.trim();
    const normalizedValue = displayValue.toLowerCase();
    if (normalizedValue.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedValue))
        throw new ContactNormalizationError("Invalid email address", "invalid");
    return { type: "email", normalizedValue, displayValue };
}

export function normalizePhone(value: string): NormalizedContact {
    const displayValue = value.trim();
    if (!displayValue.startsWith("+"))
        throw new ContactNormalizationError("A phone number needs an explicit international country code", "ambiguous");
    const normalizedValue = `+${displayValue.slice(1).replace(/[\s().-]/g, "")}`;
    if (!/^\+[1-9]\d{7,14}$/.test(normalizedValue))
        throw new ContactNormalizationError("Invalid international phone number", "invalid");
    return { type: "phone", normalizedValue, displayValue };
}

export function normalizeContactPoint(type: ContactType, value: string) {
    return type === "email" ? normalizeEmail(value) : normalizePhone(value);
}
