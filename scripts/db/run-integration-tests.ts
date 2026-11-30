import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { requireTestDatabaseUrl, resetAndMigrateTestDatabase } from "./test-database";

async function main() {
    const testUrl = requireTestDatabaseUrl();
    await resetAndMigrateTestDatabase();
    const files = (await readdir(path.resolve("tests/integration")))
        .filter((file) => file.endsWith(".test.ts"))
        .map((file) => path.join("tests/integration", file));
    if (files.length === 0) throw new Error("No PostgreSQL integration tests were found");
    const child = spawn("pnpm", ["exec", "tsx", "--test", "--test-concurrency=1", ...files], {
        stdio: "inherit",
        env: {
            ...process.env,
            NODE_ENV: "test",
            NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --conditions=react-server`.trim(),
            DATABASE_URL: testUrl,
        },
    });
    const code = await new Promise<number>((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (value) => resolve(value ?? 1));
    });
    process.exitCode = code;
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
