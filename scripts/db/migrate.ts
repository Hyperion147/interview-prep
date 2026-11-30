import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import {
    assertMigrationEnvironment,
    verifyMigrationArtifacts,
} from "./migration-safety";

const MIGRATION_LOCK_ID = 7_124_510_031;

async function main() {
    assertMigrationEnvironment(process.env);
    const verification = await verifyMigrationArtifacts();
    const client = new Client({ connectionString: process.env.DATABASE_URL });

    await client.connect();
    try {
        await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK_ID]);
        try {
            await migrate(drizzle(client), {
                migrationsFolder: "./drizzle",
            });
        } finally {
            await client.query("SELECT pg_advisory_unlock($1)", [
                MIGRATION_LOCK_ID,
            ]);
        }
    } finally {
        await client.end();
    }

    console.log(
        `Migration run completed; ${verification.migrations} committed migration(s) verified.`,
    );
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
