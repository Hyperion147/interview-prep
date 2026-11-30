# Database migration runbook

Drizzle schema files in `src/db/schema` are the model source. Committed SQL in `drizzle/`, its journal, and `migration-manifest.json` are the only supported deployment path. Files in `sql/` are legacy setup history; do not apply them after adopting the Drizzle baseline.

## Safety rules

1. Never run `drizzle-kit push` against production.
2. Never edit a committed migration. Generate a forward migration instead.
3. Never run the baseline migration over an existing TravelDesk database.
4. Back up and test restore before adopting the baseline or applying a production migration.
5. Only one migration runner may operate at a time. `pnpm db:migrate` enforces this with a PostgreSQL advisory lock.
6. Application code must remain compatible with both the pre-deploy and post-deploy schema during rolling deployment.

## Generate a migration

1. Change the Drizzle schema.
2. Generate SQL:

   ```bash
   pnpm db:generate
   ```

3. Review the SQL for locks, table rewrites, destructive operations, and data backfills.
4. Add the generated migration to `drizzle/migration-manifest.json` in journal order. Record its SHA-256 checksum, purpose, rollback or roll-forward strategy, and existing-database strategy.
5. Validate committed artifacts and drift:

   ```bash
   pnpm db:verify
   pnpm db:check-drift
   ```

6. Test clean installation and upgrade against disposable PostgreSQL databases before merging.

## Clean database installation

For an empty, disposable, or newly provisioned database:

```bash
DATABASE_URL=postgresql://... pnpm db:migrate
```

This creates Drizzle's migration journal and applies every committed migration in order.

## Existing Supabase database adoption

The existing database was created with `drizzle-kit push` plus the scripts in `sql/`. Migration `0000_pale_wolf_cub` represents that intended current schema, so replaying it would attempt to recreate existing objects.

Before adoption:

1. Take a restorable backup and record its identifier.
2. Create a disposable clone of the existing database.
3. Compare tables, columns, enum values, defaults, constraints, indexes, foreign keys, and RLS state with `drizzle/meta/0000_snapshot.json`.
4. Resolve every difference through reviewed forward SQL. Do not drop production data to make the snapshot match.
5. Verify application smoke tests and record counts on the clone.
6. Mark the baseline as applied using Drizzle's migration journal only after schema reconciliation has passed. The exact journal operation must be reviewed for the installed Drizzle version and included in the deployment change record.
7. Run `pnpm db:migrate`; it should report no baseline DDL to apply.
8. Repeat the rehearsed procedure during a maintenance window and retain the reconciliation report.

This repository deliberately does not include an automatic “baseline existing database” command. Baseline adoption is a one-time, high-risk operation that must not be inferred from table existence.

## Production migration approval

Production execution requires a release-bound approval value:

```bash
NODE_ENV=production \
DATABASE_ENV=production \
MIGRATION_RELEASE=2026-11-29.1 \
DATABASE_MIGRATION_APPROVAL=apply:2026-11-29.1 \
DATABASE_URL=postgresql://... \
pnpm db:migrate
```

Use the deployment system's secret/environment controls. Do not commit the database URL or approval value.

## Non-production emergency push

`db:push` exists only as an explicitly unsafe escape hatch for disposable, non-production databases:

```bash
DATABASE_ENV=development \
ALLOW_UNSAFE_DB_PUSH=local-only \
DATABASE_URL=postgresql://... \
pnpm db:push:unsafe
```

It is rejected when `NODE_ENV`, `VERCEL_ENV`, or `DATABASE_ENV` identifies production. Prefer migrations even in development because they exercise the deployment path.

## Failure and recovery

- If a migration fails, preserve logs and database state. Do not edit the committed migration and retry blindly.
- Determine whether PostgreSQL rolled back the statement/transaction and verify the Drizzle journal.
- Prefer a reviewed forward repair migration. Restore from backup when correctness cannot be proven.
- A checksum failure means a committed migration changed or was corrupted. Restore the original file; never update the checksum to conceal an unexplained change.
- A concurrent deploy waits on the advisory lock rather than applying migrations simultaneously.

## CI gates

The quality workflow runs:

```bash
pnpm db:check-drift
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
```

`db:check-drift` validates manifest metadata and checksums, checks Drizzle migration consistency, generates from the current schema, and fails when committed migration artifacts change.

## Migration 0001: command integrity foundation

`0001_slow_sabra.sql` adds `version` columns to existing leads and follow-ups with a non-null default of `1`, so existing rows require no destructive backfill. It also creates the initially empty `domain_audit_events` table and indexes. The application must deploy only after this migration because command routes select and advance these versions.

The migration was generated, checksummed and drift-verified locally, but was not executed against the configured database. Clean-install and upgrade execution still require disposable PostgreSQL URLs. Roll forward is preferred; if rollback is unavoidable, export audit history before removing the table or version columns.
