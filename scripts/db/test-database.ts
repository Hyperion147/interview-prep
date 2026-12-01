import "dotenv/config";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

export function requireTestDatabaseUrl() {
    const value = process.env.TEST_DATABASE_URL?.trim();
    if (!value) throw new Error("TEST_DATABASE_URL is required; DATABASE_URL is never used for integration tests");
    if (value === process.env.DATABASE_URL?.trim()) throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL");
    const url = new URL(value);
    const database = url.pathname.slice(1).toLowerCase();
    if (!database.includes("test")) throw new Error("The test database name must contain 'test'");
    if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname))
        throw new Error("Integration tests require a local disposable PostgreSQL host");
    return value;
}

export async function resetAndMigrateTestDatabase() {
    const url = requireTestDatabaseUrl();
    const pool = new Pool({ connectionString: url, max: 2 });
    try {
        await pool.query("drop schema if exists public cascade");
        await pool.query("drop schema if exists drizzle cascade");
        await pool.query("create schema public");
        await migrate(drizzle(pool), { migrationsFolder: path.resolve("drizzle") });
    } finally {
        await pool.end();
    }
}

if (process.argv[1]?.endsWith("test-database.ts")) {
    resetAndMigrateTestDatabase()
        .then(() => console.log("Disposable TravelDesk test database migrated."))
        .catch((error: unknown) => {
            console.error(error instanceof Error ? error.message : error);
            process.exitCode = 1;
        });
}
