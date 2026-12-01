export type CustomerIdentity = {
    authUserId: string;
    verifiedEmail: string;
    customerId?: string;
};

export function normalizeCustomerEmail(value: string) {
    return value.trim().toLowerCase();
}

export function ownsCustomerEmail(
    identity: CustomerIdentity,
    recordEmail: string,
) {
    return identity.verifiedEmail === normalizeCustomerEmail(recordEmail);
}
