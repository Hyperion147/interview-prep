import { spawn } from "node:child_process";
import { assertUnsafePushEnvironment } from "./migration-safety";

async function main() {
    assertUnsafePushEnvironment(process.env);

    const child = spawn(
        process.platform === "win32" ? "pnpm.cmd" : "pnpm",
        ["exec", "drizzle-kit", "push"],
        { stdio: "inherit", env: process.env },
    );
    const exitCode = await new Promise<number>((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (code) => resolve(code ?? 1));
    });
    if (exitCode !== 0) process.exitCode = exitCode;
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
