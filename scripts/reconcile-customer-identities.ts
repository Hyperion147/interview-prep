import { Pool } from "pg";
import { classifyLegacyIdentityRecords, type LegacyIdentityRecord } from "@/lib/customer-identity/reconciliation";

async function main() {
    const url = process.env.RECONCILIATION_DATABASE_URL?.trim();
    if (!url) throw new Error("RECONCILIATION_DATABASE_URL is required; this script never falls back to DATABASE_URL");
    const pool = new Pool({ connectionString: url, max: 1 });
    try {
        await pool.query("begin read only");
        const [leads, groups, visas, users] = await Promise.all([
            pool.query("select id::text as source_id, full_name as display_name, email, phone, null::text as auth_user_id from leads"),
            pool.query("select id::text as source_id, name as display_name, customer_email as email, null::text as phone, null::text as auth_user_id from traveler_groups"),
            pool.query("select id::text as source_id, applicant_name as display_name, email, phone, null::text as auth_user_id from visa_applications"),
            pool.query("select id::text as source_id, full_name as display_name, email, null::text as phone, id::text as auth_user_id from users"),
        ]);
        const records: LegacyIdentityRecord[] = [
            ...leads.rows.map((row) => ({ ...row, source: "lead", sourceId: row.source_id, displayName: row.display_name, authUserId: row.auth_user_id })),
            ...groups.rows.map((row) => ({ ...row, source: "traveler_group", sourceId: row.source_id, displayName: row.display_name, authUserId: row.auth_user_id })),
            ...visas.rows.map((row) => ({ ...row, source: "visa", sourceId: row.source_id, displayName: row.display_name, authUserId: row.auth_user_id })),
            ...users.rows.map((row) => ({ ...row, source: "user", sourceId: row.source_id, displayName: row.display_name, authUserId: row.auth_user_id })),
        ];
        console.log(JSON.stringify(classifyLegacyIdentityRecords(records), null, 2));
        await pool.query("rollback");
    } finally { await pool.end(); }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
