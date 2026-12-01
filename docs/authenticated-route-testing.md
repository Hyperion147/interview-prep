# Authenticated route security testing

## Purpose and boundary

The route suite calls the real Next.js route-handler exports and uses the same Drizzle repositories, authorization functions, validation schemas and domain commands as the application. It verifies HTTP authorization, IDOR resistance, stale-command handling, response projection and database side effects against disposable PostgreSQL.

The identities are **synthetic claims**, not Supabase-issued sessions. Local Supabase Auth and Playwright are not installed in this repository. The narrow test seam uses `AsyncLocalStorage`, is reachable only from imported test code, rejects use unless `NODE_ENV=test`, accepts no HTTP header or cookie override and is not controlled by a public environment variable. Staff permissions and status still come from the disposable database. Production requests continue through `supabase.auth.getUser()`.

## Isolation and commands

Prerequisites are Node.js, pnpm and a disposable PostgreSQL 17 database. Never point `TEST_DATABASE_URL` at an application, staging or production database. The runners require an explicit test database identity, reset it, apply the committed migrations and execute serially.

```bash
podman run --name traveldesk-test-postgres --rm \
  -e POSTGRES_USER=traveldesk_test \
  -e POSTGRES_PASSWORD=traveldesk_test \
  -e POSTGRES_DB=traveldesk_test \
  -p 55432:5432 postgres:17

export TEST_DATABASE_URL='postgresql://traveldesk_test:traveldesk_test@127.0.0.1:55432/traveldesk_test'
pnpm test:integration
pnpm test:routes
```

The route suite does not require Supabase, Gemini, Meta or payment credentials. Denied external-operation tests stop before provider access. No real communication or payment is performed. Stop a persistent container with `podman rm -f traveldesk-test-postgres`.

## Identity fixtures

| Identity | Database-backed capability |
|---|---|
| Administrator | active `admins` row; supported admin wildcard |
| Sales agent | lead read/write and follow-up management |
| Operations agent | trip read/write, applicable tasks and customer read |
| Visa specialist | visa and document read/write |
| Communication agent | conversation read/write |
| Restricted agent | legacy lead-read only |
| Suspended agent | stored permissions remain but status denies application access |
| Customer A / B | distinct verified synthetic emails and unrelated records |
| Unconfirmed customer | email claim without confirmed ownership |
| Unauthenticated visitor | explicit absence of a synthetic session |

IDs and emails are deterministic; business records are synthetic and rebuilt for every run. Broad permissions are not added to make scenarios pass.

## Authorization and side-effect matrix

| Boundary | Required authority | Permitted | Denied and expected result | Side-effect assertion |
|---|---|---|---|---|
| Leads and sales tasks | `leads:write`, `follow-ups:manage` | sales/admin | customer, restricted, suspended: 403; invalid category: 400 | lead/task/audit unchanged on failure |
| Trip proposal/revision | `trips:write` and current versions | operations/admin | customer, restricted, suspended, stale/closed: 403/409 | no trip, task, lead or success-audit mutation |
| Proposal acceptance | verified owner email and exact revision/version | owning customer | other customer, unconfirmed, anonymous: 403; stale/closed/duplicate: 409 | exact actor/revision only; no failed downstream mutation |
| Booking confirmation | `trips:write`, accepted current proposal | operations/admin | customer, restricted, suspended/unaccepted/stale: 403/409 | successful transaction wins lead, closes obsolete sales work and creates idempotent operations tasks |
| Travelers/groups | `customers:read/write`; document fields require document grant | permitted staff | customer/staff without grant: 403; mismatched parent/member: 404 | protected fields are not serialized; mismatched child unchanged |
| Documents | `documents:write` and lifecycle command | visa specialist/admin | customer/operations/restricted: 403 | version and readiness unchanged on denial |
| Visa applications | `visas:manage` | visa specialist/admin | customer/other agents: 403 | lifecycle/audit unchanged on denial |
| Conversations/messages | `conversations:read/write` | communication/admin; documented legacy lead aliases | customer/suspended: 403 | no outbound message/provider attempt on denial |
| Agent lifecycle/grants | active admin | administrator | agents, customer, suspended: 403 | self-reactivation and privilege escalation do not occur |
| Global WhatsApp settings | `whatsapp-settings:manage` | explicitly granted staff/admin | ordinary and suspended agents: 403 | settings unchanged |
| AI management | `ai:manage` | admin or documented legacy lead-write alias | restricted/customer/suspended: 403 | automation unchanged and no provider call |
| Payment | verified finance model (not implemented) | nobody through legacy command | all identities including admin: 409 | booking remains unpaid; no financial record fabricated |
| Portal data | verified email owner (temporary compatibility) | matching customer | cross-customer, forged email, unconfirmed, anonymous: 403/404 | unrelated records unchanged |

The suite also verifies that restricted payloads omit passport fields, internal lead/task notes, task generation keys, activity metadata, message actor/provider fields, financial values, agent permissions and unused AI internals.

## Covered handlers and workflows

Coverage includes trip proposal/acceptance/booking, follow-up create/list/update, traveler profile and nested member update, visa/document commands, conversation detail and send, agent list/lifecycle, WhatsApp settings, lead automation, and legacy payment lockout. These are direct handler tests, so hiding a control in the UI cannot satisfy them.

The customer portal is currently a Server Component rather than a customer JSON API. Cross-customer proposal acceptance is verified at its mutation boundary, and all existing staff endpoints tested here deny customer identities. Browser rendering and a complete portal-resource matrix remain deferred until local Supabase Auth and stable customer identities exist.

## Known limitations

- Legacy `leads:read` grants conversation/customer/document-metadata/trip read; `leads:write` also grants related writes and AI operations. This does not grant global settings, agent administration or finance.
- There is no organization, branch, team, owner or assigned-record scope. The suite does not prove staff record-level isolation.
- Verified email is still the customer ownership key. Stable customer/auth identity is TD-P0-02.
- Webhook acknowledgement still precedes a durable job. Crash/replay/provider-outage guarantees require TD-P0-04.
- No browser E2E suite runs because Playwright and local Supabase Auth are absent.
- The legacy trip structure is not a full quote/booking model, and payment stays locked until a financial ledger exists.

## Remaining mutation audit findings

- Package lifecycle/delete and conversation-note audit defects were resolved in the foundation-closure slice; their route regressions use the same disposable suite.
- Organization-wide messaging policy is now versioned, reasoned and audited; per-conversation automation already uses versioned commands.
- Public enquiry and chatbot actions have intentionally public entry points; their abuse, consent and durable-delivery controls remain part of intake hardening and TD-P0-04.
- Customer portal reads are Server Components joined by verified email. Complete browser/Server Component IDOR coverage only after TD-P0-02 supplies stable identity links.

No additional domain refactor was introduced in this verification slice.

## CI

The `database-security` job starts PostgreSQL 17 and runs `pnpm test:integration` followed by `pnpm test:routes`. The standard `validate` job separately checks drift, types, lint, unit tests and production build. Neither job requires production credentials.
