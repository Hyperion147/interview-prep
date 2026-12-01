import path from "node:path";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";
import { requireTestDatabaseUrl } from "./test-database";

async function main() {
    const url = requireTestDatabaseUrl();
    const root = process.cwd();
    const stage = await mkdtemp(path.join(tmpdir(), "traveldesk-legacy-"));
    const pool = new Pool({ connectionString: url, max: 2 });

    try {
        await mkdir(path.join(stage, "meta"));
        await cp(path.join(root, "drizzle/0000_pale_wolf_cub.sql"), path.join(stage, "0000_pale_wolf_cub.sql"));
        const journal = JSON.parse(await readFile(path.join(root, "drizzle/meta/_journal.json"), "utf8"));
        journal.entries = journal.entries.slice(0, 1);
        await writeFile(path.join(stage, "meta/_journal.json"), JSON.stringify(journal));

        await pool.query("drop schema if exists public cascade");
        await pool.query("drop schema if exists drizzle cascade");
        await pool.query("create schema public");
        await migrate(drizzle(pool), { migrationsFolder: stage });

        const authId = "10000000-0000-4000-8000-000000000001";
        const leadId = "20000000-0000-4000-8000-000000000001";
        const groupId = "30000000-0000-4000-8000-000000000001";
        await pool.query("insert into users (id,email,full_name) values ($1,$2,$3)", [authId, "legacy@example.test", "Legacy User"]);
        await pool.query("insert into leads (id,full_name,email,phone,destination) values ($1,$2,$3,$4,$5)", [leadId, "Legacy Customer", "legacy@example.test", "+12025550123", "Paris"]);
        await pool.query("insert into traveler_groups (id,lead_id,name,customer_email) values ($1,$2,$3,$4)", [groupId, leadId, "Legacy Group", "legacy@example.test"]);

        await migrate(drizzle(pool), { migrationsFolder: path.join(root, "drizzle") });
        const result = await pool.query(
            "select l.email,l.version,g.customer_email,g.version,u.email from leads l join traveler_groups g on g.lead_id=l.id join users u on u.id=$1 where l.id=$2",
            [authId, leadId],
        );
        if (result.rowCount !== 1) throw new Error("Synthetic legacy records were not preserved");
        if (result.rows[0].version !== 1) throw new Error("Lead version was not backfilled safely");
        console.log("Synthetic legacy upgrade preserved users, leads, and traveler groups.");
    } finally {
        await pool.end();
        await rm(stage, { recursive: true, force: true });
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
