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

## Disposable PostgreSQL integration tests

Integration tests never fall back to `DATABASE_URL`. `TEST_DATABASE_URL` must identify a distinct local database whose name contains `test`; remote hosts and equality with the application URL are rejected. With Podman or Docker Compose:

```bash
podman compose -f compose.test-db.yml up -d
TEST_DATABASE_URL=postgresql://traveldesk_test:traveldesk_test@127.0.0.1:55432/traveldesk_test pnpm db:test:setup
TEST_DATABASE_URL=postgresql://traveldesk_test:traveldesk_test@127.0.0.1:55432/traveldesk_test pnpm test:integration
podman compose -f compose.test-db.yml down
```

The setup deliberately drops and recreates only `public` and Drizzle's journal schema after validating the URL. The integration runner resets the disposable database, applies all committed migrations, and runs serial PostgreSQL-backed tests with the test URL injected only into that child process.

`db:check-drift` validates manifest metadata and checksums, checks Drizzle migration consistency, generates from the current schema, and fails when committed migration artifacts change.

## Migration 0001: command integrity foundation

`0001_slow_sabra.sql` adds `version` columns to existing leads and follow-ups with a non-null default of `1`, so existing rows require no destructive backfill. It also creates the initially empty `domain_audit_events` table and indexes. The application must deploy only after this migration because command routes select and advance these versions.

The migration was generated, checksummed, drift-verified, and installed from scratch in disposable PostgreSQL. It has not been applied to the configured application or production database. Roll forward is preferred; if rollback is unavoidable, export audit history before removing the table or version columns.

## Migrations 0002 and 0003: visa/document integrity

`0002_overjoyed_the_liberteens.sql` adds operational visa states, independent customer visibility, aggregate versions, and reviewer metadata. Existing rows receive version `1`; legacy `published` rows are backfilled visible, while legacy status values remain for compatibility. `0003_hard_doorman.sql` adds `under_review` to traveler document metadata. PostgreSQL enum additions should be rolled forward rather than removed in place. Deploy migrations before the command routes/UI, and retain a backup plus legacy-status reconciliation report.

## Migration 0004: workforce, traveler and conversation integrity

`0004_colorful_sinister_six.sql` adds non-null version columns with default `1` to agents, traveler groups, travelers and conversations. It also adds nullable handoff reasons and outbound sender attribution. No historical actor or handoff reason is inferred. Deploy this migration before the Task 6C command routes. Roll forward is preferred; export audit and assignment data before any exceptional rollback.

## Migration 0005: proposal and operational-task integrity

`0005_wild_meteorite.sql` adds proposal/aggregate versions and nullable acceptance evidence to `trip_workflow`, plus task category and unique generation identity to `follow_ups`. Existing tasks become `unclassified`; the migration does not infer purpose from titles. Existing `accepted`, `booked`, or legacy `paid` stages reliably backfill only `accepted_revision = proposal_revision`; historical actor and timestamp remain unknown.

Deploy migration 0005 before the Task 6D routes/UI. Fresh installation and disposable PostgreSQL integration installation apply all migrations in order. Roll forward is preferred because the new enum and acceptance/task evidence may be used immediately; before exceptional rollback, export acceptance evidence, categories, generation keys and audit events.

## Migrations 0006 and 0007: foundation closure

`0006_thankful_martin_li.sql` adds package retirement, package optimistic versions, retirement metadata, internal-note author attribution and disabled defaults for newly created global/per-conversation automation records. It preserves existing rows and does not invent historical retirement reasons or note authors. Existing automation choices are not rewritten.

`0007_dark_swordsman.sql` adds version `1` to the global messaging-policy aggregate so future changes can reject stale clients and write reliable audit history. Deploy both migrations before the package-command, audited-note and messaging-policy routes. Roll forward is preferred because the package enum value cannot be removed safely after use.

## Migration 0008: stable customer identity expansion

`0008_dusty_ulik.sql` creates stable customers, customer contact points and explicit Supabase authentication identity links. It adds nullable customer foreign keys to leads, traveler groups and visa applications. Conversations, follow-ups and trip workflows derive identity through their lead; documents derive it through their traveler group or visa parent.

This migration performs no identity backfill, verification inference, merge or ownership transfer. Existing email and phone fields remain historical/operational snapshots. Run `pnpm db:test:legacy-upgrade` against disposable PostgreSQL and the read-only reconciliation command before preparing a separately reviewed backfill.
