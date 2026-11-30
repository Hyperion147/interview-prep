import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
    assertMigrationEnvironment,
    assertUnsafePushEnvironment,
    verifyMigrationArtifacts,
} from "../scripts/db/migration-safety";

test("allows non-production migrations with a database URL", () => {
    assert.doesNotThrow(() =>
        assertMigrationEnvironment({
            NODE_ENV: "development",
            DATABASE_URL: "postgresql://example.invalid/db",
        }),
    );
});

test("requires release-bound approval for production migrations", () => {
    const base = {
        NODE_ENV: "production",
        DATABASE_URL: "postgresql://example.invalid/db",
        MIGRATION_RELEASE: "2026-11-29.1",
    };
    assert.throws(() => assertMigrationEnvironment(base), /approval/);
    assert.throws(
        () =>
            assertMigrationEnvironment({
                ...base,
                DATABASE_MIGRATION_APPROVAL: "apply:another-release",
            }),
        /approval/,
    );
    assert.doesNotThrow(() =>
        assertMigrationEnvironment({
            ...base,
            DATABASE_MIGRATION_APPROVAL: "apply:2026-11-29.1",
        }),
    );
});

test("never permits db:push in production", () => {
    assert.throws(
        () =>
            assertUnsafePushEnvironment({
                NODE_ENV: "production",
                DATABASE_URL: "postgresql://example.invalid/db",
                ALLOW_UNSAFE_DB_PUSH: "local-only",
            }),
        /forbidden/,
    );
});

test("requires explicit approval for a non-production db:push", () => {
    assert.throws(
        () =>
            assertUnsafePushEnvironment({
                NODE_ENV: "development",
                DATABASE_URL: "postgresql://example.invalid/db",
            }),
        /ALLOW_UNSAFE_DB_PUSH/,
    );
});

test("validates journal, manifest metadata, and SQL checksums", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "traveldesk-migrations-"));
    try {
        await mkdir(path.join(root, "drizzle", "meta"), { recursive: true });
        const sql = "select 1;\n";
        await writeFile(path.join(root, "drizzle", "0000_test.sql"), sql);
        await writeFile(
            path.join(root, "drizzle", "meta", "_journal.json"),
            JSON.stringify({ entries: [{ tag: "0000_test" }] }),
        );
        await writeFile(
            path.join(root, "drizzle", "migration-manifest.json"),
            JSON.stringify({
                version: 1,
                entries: [
                    {
                        tag: "0000_test",
                        file: "0000_test.sql",
                        sha256: createHash("sha256").update(sql).digest("hex"),
                        purpose: "Test migration",
                        rollbackStrategy: "Restore test fixture",
                        existingDatabaseStrategy: "Verify then baseline",
                    },
                ],
            }),
        );

        assert.deepEqual(await verifyMigrationArtifacts(root), {
            migrations: 1,
        });
        await writeFile(path.join(root, "drizzle", "0000_test.sql"), "select 2;\n");
        await assert.rejects(
            verifyMigrationArtifacts(root),
            /checksum does not match/,
        );
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
