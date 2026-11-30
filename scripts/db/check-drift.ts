import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { verifyMigrationArtifacts } from "./migration-safety";

function run(command: string, args: string[], env = process.env) {
    return new Promise<void>((resolve, reject) => {
        const child = spawn(command, args, { stdio: "inherit", env });
        child.once("error", reject);
        child.once("exit", (code) => {
            if (code === 0) resolve();
            else reject(new Error(`${command} exited with code ${code ?? 1}`));
        });
    });
}

async function captureArtifacts(directory: string): Promise<string[]> {
    const entries = await readdir(directory, { withFileTypes: true });
    const artifacts: string[] = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        const absolutePath = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            artifacts.push(...(await captureArtifacts(absolutePath)));
            continue;
        }
        const contents = await readFile(absolutePath);
        artifacts.push(
            `${path.relative(process.cwd(), absolutePath)}:${createHash("sha256").update(contents).digest("hex")}`,
        );
    }
    return artifacts;
}

async function main() {
    await verifyMigrationArtifacts();
    const before = await captureArtifacts(path.join(process.cwd(), "drizzle"));
    const command = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
    const generationEnv = {
        ...process.env,
        DATABASE_URL:
            process.env.DATABASE_URL ??
            "postgresql://migration_generation:unused@127.0.0.1:1/traveldesk",
    };

    await run(command, ["exec", "drizzle-kit", "check"], generationEnv);
    await run(command, ["exec", "drizzle-kit", "generate"], generationEnv);
    await verifyMigrationArtifacts();
    const after = await captureArtifacts(path.join(process.cwd(), "drizzle"));
    if (JSON.stringify(before) !== JSON.stringify(after)) {
        throw new Error("Drizzle generation changed committed migration artifacts");
    }
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    console.error(
        "Schema drift detected or migration artifacts are invalid. Run pnpm db:generate, add the required manifest metadata, and commit the result.",
    );
    process.exitCode = 1;
});
