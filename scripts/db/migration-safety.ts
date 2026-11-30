import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

export const PRODUCTION_APPROVAL_PREFIX = "apply:";
export const LOCAL_PUSH_APPROVAL = "local-only";

type Environment = Record<string, string | undefined>;

export type MigrationManifestEntry = {
    tag: string;
    file: string;
    sha256: string;
    purpose: string;
    rollbackStrategy: string;
    existingDatabaseStrategy: string;
};

type MigrationManifest = {
    version: 1;
    entries: MigrationManifestEntry[];
};

type DrizzleJournal = {
    entries: Array<{ tag: string }>;
};

export function isProductionEnvironment(env: Environment) {
    return (
        env.NODE_ENV === "production" ||
        env.VERCEL_ENV === "production" ||
        env.DATABASE_ENV === "production"
    );
}

export function assertMigrationEnvironment(env: Environment) {
    if (!env.DATABASE_URL) {
        throw new Error("DATABASE_URL is required to apply migrations");
    }

    if (!isProductionEnvironment(env)) return;

    const release = env.MIGRATION_RELEASE?.trim();
    if (!release) {
        throw new Error(
            "MIGRATION_RELEASE is required for a production migration",
        );
    }

    const expected = `${PRODUCTION_APPROVAL_PREFIX}${release}`;
    if (env.DATABASE_MIGRATION_APPROVAL !== expected) {
        throw new Error(
            `Production migration approval must equal ${expected}`,
        );
    }
}

export function assertUnsafePushEnvironment(env: Environment) {
    if (isProductionEnvironment(env)) {
        throw new Error("db:push is forbidden in production");
    }
    if (env.ALLOW_UNSAFE_DB_PUSH !== LOCAL_PUSH_APPROVAL) {
        throw new Error(
            `Set ALLOW_UNSAFE_DB_PUSH=${LOCAL_PUSH_APPROVAL} for an intentional non-production push`,
        );
    }
    if (!env.DATABASE_URL) {
        throw new Error("DATABASE_URL is required for db:push");
    }
}

function sha256(value: string) {
    return createHash("sha256").update(value).digest("hex");
}

export async function verifyMigrationArtifacts(root = process.cwd()) {
    const drizzleDirectory = path.join(root, "drizzle");
    const journalPath = path.join(drizzleDirectory, "meta", "_journal.json");
    const manifestPath = path.join(drizzleDirectory, "migration-manifest.json");

    const journal = JSON.parse(
        await readFile(journalPath, "utf8"),
    ) as DrizzleJournal;
    const manifest = JSON.parse(
        await readFile(manifestPath, "utf8"),
    ) as MigrationManifest;

    if (manifest.version !== 1) {
        throw new Error(`Unsupported migration manifest version`);
    }

    const sqlFiles = (await readdir(drizzleDirectory))
        .filter((file) => file.endsWith(".sql"))
        .sort();
    const journalTags = journal.entries.map((entry) => entry.tag);
    const manifestTags = manifest.entries.map((entry) => entry.tag);
    const expectedFiles = journalTags.map((tag) => `${tag}.sql`);

    if (new Set(journalTags).size !== journalTags.length) {
        throw new Error("Drizzle journal contains duplicate migration tags");
    }
    if (JSON.stringify(sqlFiles) !== JSON.stringify(expectedFiles)) {
        throw new Error(
            `Migration files do not match the Drizzle journal: expected ${expectedFiles.join(", ")}; found ${sqlFiles.join(", ")}`,
        );
    }
    if (JSON.stringify(manifestTags) !== JSON.stringify(journalTags)) {
        throw new Error(
            "Migration manifest order does not match the Drizzle journal",
        );
    }

    for (const entry of manifest.entries) {
        if (
            !entry.purpose.trim() ||
            !entry.rollbackStrategy.trim() ||
            !entry.existingDatabaseStrategy.trim()
        ) {
            throw new Error(
                `Migration ${entry.tag} is missing required operational metadata`,
            );
        }
        if (entry.file !== `${entry.tag}.sql`) {
            throw new Error(`Migration ${entry.tag} has an invalid file name`);
        }
        const contents = await readFile(
            path.join(drizzleDirectory, entry.file),
            "utf8",
        );
        if (sha256(contents) !== entry.sha256) {
            throw new Error(`Migration ${entry.tag} checksum does not match`);
        }
    }

    return { migrations: journalTags.length };
}
