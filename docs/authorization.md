# Authorization boundaries

## Stable customer ownership

Customer portal authority is an active `customer_auth_identities` link from the Supabase subject to a stable customer UUID. Matching email or phone values are contact evidence only and do not grant ownership. Link and revoke operations are administrator-only, transactional and audited. Existing portal loaders still using verified-email compatibility are explicitly unresolved and must cut over only after reviewed customer relationships are applied.

## Security model

TravelDesk separates four concerns:

1. **Authentication** — Supabase verifies the browser user.
2. **Resource permission** — an active staff record grants an operation such as `customers:read`.
3. **Record permission** — future ownership/team rules will decide which customer or lead rows that staff member may access.
4. **Organization isolation** — a future `organization_id` boundary will prevent cross-agency access.

Field-level permissions currently apply to traveler passport/document data through `documents:read` and `documents:write`. Full record and organization isolation are not yet implemented.

## Central permission registry

The registry is `src/lib/auth/permissions.ts`. Existing stored permissions remain valid:

| Legacy permission | Compatibility grants |
|---|---|
| `leads:read` | lead, customer/traveler, document metadata, conversation, and trip read |
| `leads:write` | lead, customer/traveler, document, conversation, trip write, and lead AI actions |
| `follow-ups:manage` | follow-up operations |
| `visas:manage` | visa operations |
| `packages:manage` | package operations |

Compatibility does **not** grant global WhatsApp settings, agent management, or financial payment commands. New agent permission writes are restricted to the registry. `agents:manage` remains admin-only in the current UI/API.

Agent status and permission mutations are explicit admin commands. Staff cannot modify their own agent privileges. Conversation and traveler-group assignment validates that the target agent is active and possesses the corresponding write permission. These checks do not yet provide organization or assigned-record isolation; TD-P0-01 remains open.

## Boundary inventory

| Boundary | Resource/operation | Enforcement | Remaining limitation |
|---|---|---|---|
| Admin dashboard | leads, follow-ups, visas, packages | each query is executed only with its resource permission | no owner/team row scope |
| Admin pages | module read/manage | page guard plus API guard | layout is not the sole boundary |
| Sidebar/actions | module/action visibility | permission-aware rendering | usability only; server checks remain authoritative |
| Lead APIs | lead CRUD | `leads:read` / `leads:write` | all permitted agents see all leads |
| Inbox/WhatsApp | conversations | `conversations:read/write` | legacy lead aliases retained |
| Lead AI | generate/manage | `ai:generate/manage` | AI governance remains a later task |
| Global WhatsApp settings | organization-wide configuration | `whatsapp-settings:manage` | no organization entity yet |
| Traveler list/profile | customer/traveler information | `customers:read/write` | legacy lead aliases retained |
| Passport/documents | sensitive fields and document commands | `documents:read/write` | object storage policies remain later work |
| Related visas | visa rows nested in traveler response | queried only with `visas:manage` | email relation is temporary |
| Trips | read/propose/book | `trips:read/write` | one trip per lead remains |
| Financial dashboard values | pipeline monetary fields | `finance:read` | lead API field-level projection remains future hardening |
| Legacy payment command | mark paid | always denied | no payment evidence model exists; finance must replace it |
| Agent administration | create/update/delete/grants | active admin only | no delegated admin role |
| Customer portal | own trips/travelers/visas/documents | verified session email normalized server-side | mutable email is not stable identity |
| Proposal acceptance | own proposal | verified session email equals stored trip email | stable customer ID is pending |
| Proposal revision / booking | exact proposal version / accepted current revision | `trips:write` plus transactional domain rules | no supplier or finance evidence model |
| WhatsApp webhook | inbound provider event | Meta HMAC and provider identifiers, not browser auth | durable worker/tenant scope pending |
| Public package API/chatbot | public read/service | intentionally public, with chatbot quota | abuse controls remain limited |

## Customer ownership compatibility

`getCustomerIdentity()` uses `supabase.auth.getUser()` and requires `email_confirmed_at`. Request bodies never provide the ownership email. `ownsCustomerEmail()` normalizes and compares the verified email with stored record ownership.

Email ownership is temporary. Email can change, two accounts may be merged, and historical records may contain inconsistent casing or stale addresses. The stable customer identity milestone must add an auth-identity link and customer foreign keys before email ownership can be retired.

## Internal service trust boundaries

- Browser staff requests require an active database staff identity and resource permission.
- Customer requests require a verified Supabase user and explicit ownership comparison.
- Meta webhook processing requires a valid HMAC and provider identifiers; it does not use a browser session.
- Future scheduled workers must consume authenticated, organization-scoped jobs created through the transactional outbox. They must not expose unrestricted public endpoints.

## Future schema requirements

- `organizations`, branches, teams, memberships, and scoped grants
- `organization_id` on every business record
- stable `customers` and `customer_auth_identities`
- lead/opportunity owner and team fields
- manager-team visibility and temporary delegation records
- B2B partner membership and customer isolation
- document sensitivity/access-event records
- audit events containing actor, scope, command, and before/after references

TD-P0-01 remains open until organization and record-level isolation are implemented and tested.

## Authenticated route verification

The disposable route-handler test architecture, identity fixtures, authorization matrix, IDOR cases and reproducible commands are documented in [authenticated-route-testing.md](./authenticated-route-testing.md). It uses test-only synthetic claims, not Supabase-issued sessions. The route suite verifies real authorization, database and domain boundaries and is intentionally separate from the PostgreSQL domain-command suite.
