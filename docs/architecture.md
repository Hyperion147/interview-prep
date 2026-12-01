# Architecture and workflows

## Application boundaries

TravelDesk has three primary boundaries:

1. Public and customer routes under `src/app`, including the landing site, enquiry flow, authentication, packages, and `/portal`.
2. Staff routes under `src/app/admin`, protected by the admin layout and permission-aware API handlers.
3. Server integrations under `src/app/api`, including CRM CRUD, Gemini features, WhatsApp messaging, and Meta webhooks.

Database access is centralized through `src/db/index.ts`, with Drizzle schemas in `src/db/schema`. Supabase provides authentication while PostgreSQL remains the source of truth for CRM records.

## Runtime validation and API errors

Untrusted JSON, route parameters, webhook payloads, and AI structured output are validated with domain Zod schemas in `src/lib/validation`. Protected mutation handlers follow authentication → authorization → validation → authorized record lookup → business precondition → mutation. Webhooks verify the provider signature before parsing their provider-tolerant schema.

Migrated endpoints return `{ error, code, fieldErrors? }` for validation failures. `fieldErrors` never contains submitted values. The application convention is 400 for malformed/structurally invalid input, 401 for missing authentication, 403 for permission denial, 404 for missing or concealed records, 409 for state conflicts, 429 for quotas, 502/503 for provider/availability failures, and 500 for unexpected failures. Existing `error` strings remain for frontend compatibility.

The complete boundary inventory and remaining PATCH defects are documented in [runtime-validation.md](./runtime-validation.md).

Lead and follow-up lifecycle commands, transition tables, optimistic concurrency and audit behavior are documented in [domain-commands.md](./domain-commands.md).

PATCH schemas preserve omitted values separately from explicit `null`, empty strings, zero, and `false`. The broader command/state-transition and optimistic-concurrency refactor remains TD-P0-05 and is not complete.

## Role model

- `users` contains customer identities created through Google OAuth or email/password registration.
- `admins` contains privileged staff identities.
- `agents` contains staff provisioned by an admin, including status and permissions.

`getStaffIdentity()` validates the Supabase user against `admins` and `agents`. API routes use `canAccess(permission)` or `requireAdmin()` rather than trusting a role sent by the browser.

Agent lifecycle changes are admin-only commands. Suspended agents immediately fail identity resolution, cannot receive new assignments, and have supported active traveler-group/conversation ownership reassigned or returned to an unassigned queue. Historical records retain the original actor through audit history.

Staff authorization is fail-closed. Missing Supabase configuration, missing or invalid claims, inactive staff records, and absent permissions all deny access. Local development has no implicit authentication bypass; configure Supabase to exercise protected CRM routes. Proxy and layout redirects improve navigation but are not substitutes for authorization in protected data loaders and route handlers.

Resource permissions and the current boundary inventory are documented in [authorization.md](./authorization.md). Resource authorization is implemented now; organization and record ownership remain explicit future layers.

## Lead lifecycle

The operational lifecycle is:

```text
Enquiry → Lead → Conversation → Qualification → Proposal → Booking → Trip
                   ↓                ↓              ↓
               Follow-up        Traveler data   Visa workflow
```

Lead statuses are `new`, `contacted`, `qualified`, `proposal_sent`, `won`, and `lost`.

Automation can:

- Generate a Gemini lead summary and lead score
- Produce a suggested WhatsApp reply
- Decide whether a conversation needs human review
- Create or expose scheduled follow-up work
- Record automation history and staff acceptance

Sensitive requests, explicit requests for a human, stale messages, unsupported content, and messages outside the configured automation window are handed to staff.

## WhatsApp conversation flow

1. Meta calls `GET /api/webhooks/whatsapp` to verify the configured token.
2. Meta sends message and delivery events to `POST /api/webhooks/whatsapp`.
3. The endpoint validates the `X-Hub-Signature-256` HMAC using `WHATSAPP_APP_SECRET`.
4. Inbound messages are normalized and stored idempotently by Meta message ID.
5. The lead and automation state are updated.
6. Eligible messages receive a concise Gemini-assisted response; other messages enter the staff inbox.
7. Outbound delivery states are updated without allowing an older event to regress a newer state.

## Traveler profiles

`traveler_groups` represents a customer party and can link back to a lead and assigned agent. A group includes emergency-contact metadata and contains one or more `travelers`.

Group lifecycle is versioned and command-driven. Readiness counts are derived from travelers and document metadata; group status is not a readiness percentage. Traveler writes always verify the group/traveler relationship.

A traveler record stores only the passport suffix needed by the CRM UI, alongside passport country and expiry. Full document files should be kept in a private Supabase Storage bucket; `traveler_documents.storage_path` stores the private object path rather than a public URL.

Document states are `requested`, `uploaded`, `approved`, `rejected`, and `expired`. Rejections retain a customer-visible reason.

## Visa workflow

Visa applications contain the authoritative operational application stage, an independent customer-visibility flag, and cached document-readiness projections. `visa_checklist_items` is the authoritative source for required-document review state. Application stage, readiness, and publication are deliberately separate.

Checklist states are:

- `missing`
- `uploaded`
- `under_review`
- `approved`
- `rejected`
- `not_required`

Explicit review commands recalculate the parent application progress and document status in the same transaction. The customer portal exposes only deliberately published applications and appropriate checklist action/rejection information, while staff review from the visa detail workspace. Email ownership remains a temporary limitation pending stable customer identity work.

## Customer portal

The portal joins records by the authenticated, confirmed customer email. It exposes only that customer’s:

- Active proposals and bookings
- Traveler party
- Document status and rejection feedback
- Visa applications and checklist progress
- Prioritized next actions

The portal does not accept a customer ID from the browser. The server derives identity from the Supabase session.

## Temporary trip workflow boundary

`trip_workflow` remains a one-row-per-lead compatibility aggregate. It now records a proposal revision, optimistic aggregate version, accepted revision, acceptance time and accepting auth user. Proposal acceptance targets the exact displayed revision, so a stale browser cannot accept revised terms. Accepted terms are not editable; booking confirmation is a separate staff command.

Sales state, proposal/acceptance state, internal booking state, operational tasks and financial evidence are distinct. A `booked` trip means TravelDesk created the internal operational obligation; it does not prove supplier inventory, payment, visa approval or departure readiness. Those unsupported facts are shown as unavailable rather than inferred.

Booking generates deterministic operations tasks for traveller-detail review, travel-document/visa applicability review and supplier-arrangement review. They are review tasks because the compatibility model lacks reliable travel dates, supplier reservations and visa applicability. `leads.nextFollowUpAt` remains the sales projection; operational next work is derived from classified follow-ups.

## UI conventions

- Use shadcn/Base UI primitives from `src/components/ui`.
- Use `SelectField` rather than native `<select>` elements.
- Use Sonner through the CRM request helper for mutation feedback.
- Use skeletons for route and record loading states.
- Prefer a list/detail workspace for relationship records.
- Put the current status and next action near the top of a detail view.
- When rendering a Next.js `Link` through the Base UI `Button` render prop, set `nativeButton={false}`.

## Next.js request-time constraints

This project uses Cache Components. Supabase validates token expiry with the current time, so session checks must not run in the prerender shell.

Server Components that read Supabase sessions must:

1. Live behind an appropriate `Suspense` boundary where practical.
2. Call `await connection()` before `auth.getUser()` or another helper that evaluates the session.
3. Opt out with `export const instant = false` where the route cannot satisfy instant-navigation validation.

Client effects using `AbortController` must handle the rejected request and abort with a cleanup reason to avoid unhandled development errors.
