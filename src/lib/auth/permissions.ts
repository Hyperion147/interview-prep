export const PERMISSIONS = {
    leadsRead: "leads:read",
    leadsWrite: "leads:write",
    customersRead: "customers:read",
    customersWrite: "customers:write",
    documentsRead: "documents:read",
    documentsWrite: "documents:write",
    conversationsRead: "conversations:read",
    conversationsWrite: "conversations:write",
    followUpsManage: "follow-ups:manage",
    packagesManage: "packages:manage",
    tripsRead: "trips:read",
    tripsWrite: "trips:write",
    visasManage: "visas:manage",
    aiGenerate: "ai:generate",
    aiManage: "ai:manage",
    whatsappSettingsManage: "whatsapp-settings:manage",
    agentsManage: "agents:manage",
    financeRead: "finance:read",
    financeRecordPayment: "finance:record-payment",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** Legacy grants keep existing agents operational while new resource scopes are introduced. */
export const LEGACY_PERMISSION_GRANTS: Partial<
    Record<Permission, readonly Permission[]>
> = {
    [PERMISSIONS.customersRead]: [PERMISSIONS.leadsRead],
    [PERMISSIONS.customersWrite]: [PERMISSIONS.leadsWrite],
    [PERMISSIONS.documentsRead]: [PERMISSIONS.leadsRead],
    [PERMISSIONS.documentsWrite]: [PERMISSIONS.leadsWrite],
    [PERMISSIONS.conversationsRead]: [PERMISSIONS.leadsRead],
    [PERMISSIONS.conversationsWrite]: [PERMISSIONS.leadsWrite],
    [PERMISSIONS.tripsRead]: [PERMISSIONS.leadsRead],
    [PERMISSIONS.tripsWrite]: [PERMISSIONS.leadsWrite],
    [PERMISSIONS.aiGenerate]: [PERMISSIONS.leadsWrite],
    [PERMISSIONS.aiManage]: [PERMISSIONS.leadsWrite],
};

export const AGENT_PERMISSION_OPTIONS = [
    PERMISSIONS.leadsRead,
    PERMISSIONS.leadsWrite,
    PERMISSIONS.customersRead,
    PERMISSIONS.customersWrite,
    PERMISSIONS.documentsRead,
    PERMISSIONS.documentsWrite,
    PERMISSIONS.conversationsRead,
    PERMISSIONS.conversationsWrite,
    PERMISSIONS.followUpsManage,
    PERMISSIONS.tripsRead,
    PERMISSIONS.tripsWrite,
    PERMISSIONS.visasManage,
    PERMISSIONS.packagesManage,
    PERMISSIONS.aiGenerate,
    PERMISSIONS.aiManage,
    PERMISSIONS.whatsappSettingsManage,
    PERMISSIONS.financeRead,
    PERMISSIONS.financeRecordPayment,
] as const;

const agentPermissionSet = new Set<string>(AGENT_PERMISSION_OPTIONS);

export function sanitizeAgentPermissions(values: unknown): Permission[] {
    if (!Array.isArray(values)) return [];
    return [...new Set(values.filter((value): value is Permission =>
        typeof value === "string" && agentPermissionSet.has(value),
    ))];
}
