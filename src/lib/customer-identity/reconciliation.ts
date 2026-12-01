import { ContactNormalizationError, normalizeContactPoint, type ContactType } from "./normalization";

export type LegacyIdentityRecord = { source: string; sourceId: string; displayName?: string | null; email?: string | null; phone?: string | null; authUserId?: string | null };

export type ReconciliationReport = {
    totalSourceRecords: number;
    uniqueNormalizedContacts: number;
    insufficientRecords: number;
    sharedContactClusters: number;
    proposedCustomers: number;
    proposedRelationships: number;
    ambiguousAuthOwnership: number;
    humanReviewRecords: number;
    excludedFromAutomaticLinking: number;
    existingStableIdentities: number;
    potentialDuplicateClusters: number;
    conflictingEmailPhoneMatches: number;
    sharedContactPoints: number;
};

export function classifyLegacyIdentityRecords(records: LegacyIdentityRecord[]): ReconciliationReport {
    const contacts = new Map<string, Set<string>>();
    const authOwners = new Map<string, Set<string>>();
    let insufficientRecords = 0;
    let proposedRelationships = 0;
    let humanReviewRecords = 0;

    for (const record of records) {
        const recordKey = `${record.source}:${record.sourceId}`;
        let valid = 0;
        for (const [type, value] of [["email", record.email], ["phone", record.phone]] as [ContactType, string | null | undefined][]) {
            if (!value) continue;
            try {
                const normalized = normalizeContactPoint(type, value);
                const key = `${type}:${normalized.normalizedValue}`;
                const owners = contacts.get(key) ?? new Set<string>();
                owners.add(recordKey);
                contacts.set(key, owners);
                valid += 1;
            } catch (error) {
                if (!(error instanceof ContactNormalizationError)) throw error;
            }
        }
        if (!valid) insufficientRecords += 1;
        else proposedRelationships += 1;
        if (record.authUserId) {
            const owners = authOwners.get(record.authUserId) ?? new Set<string>();
            owners.add(recordKey);
            authOwners.set(record.authUserId, owners);
        }
    }
    const sharedContactClusters = [...contacts.values()].filter((owners) => owners.size > 1).length;
    const ambiguousAuthOwnership = [...authOwners.values()].filter((owners) => owners.size > 1).length;
    humanReviewRecords = new Set([...contacts.values()].filter((owners) => owners.size > 1).flatMap((owners) => [...owners])).size;
    return {
        totalSourceRecords: records.length,
        uniqueNormalizedContacts: contacts.size,
        insufficientRecords,
        sharedContactClusters,
        proposedCustomers: records.filter((record) => Boolean(record.displayName?.trim()) && Boolean(record.email || record.phone)).length,
        proposedRelationships,
        ambiguousAuthOwnership,
        humanReviewRecords,
        excludedFromAutomaticLinking: insufficientRecords + humanReviewRecords,
        existingStableIdentities: 0,
        potentialDuplicateClusters: sharedContactClusters,
        conflictingEmailPhoneMatches: 0,
        sharedContactPoints: sharedContactClusters,
    };
}
