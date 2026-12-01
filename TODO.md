# TravelDesk — Production CRM Architecture and Workflow Audit

> Repository audit date: 2026-11-29. Scope: current source, SQL, schemas, routes, UI, auth, AI, WhatsApp, portal, scripts, and tests. This is the sole planning artifact; no application code was changed.

## 1. Executive summary

TravelDesk is an **alpha-quality vertical CRM prototype**, not yet production-safe. It already has useful end-to-end slices: Supabase authentication, three staff roles, lead and follow-up CRUD, WhatsApp webhook verification and message persistence, Gemini lead insights, a shared inbox, packages, traveler/visa records, a customer portal, and a basic proposal-to-payment path. The strongest implementation is the WhatsApp ingestion path: signature verification, event/message idempotency, handoff detection, bounded AI input, and persisted activity are present.

The central architectural risk is that `leads` represents customer, enquiry, opportunity, and sales pipeline at once, while `trip_workflow` represents quote, acceptance, booking, and payment in a single row keyed by lead. This prevents repeat-customer history, multiple trips or quote revisions, supplier operations, partial payments, cancellation/refund accounting, and reliable analytics. Authorization is permission-level only; there is no organization, branch, team, owner, or record-level scope. Portal ownership relies on mutable email addresses. Webhook work is acknowledged before a durable job exists. Payment is a stage flag rather than a financial record.

Recommended direction: evolve incrementally into a modular monolith with PostgreSQL as the system of record, explicit domain aggregates, a transactional outbox, durable workers, immutable audit/finance records, stable customer identities, scoped authorization, and role-specific workspaces. Keep Next.js, Drizzle, Supabase Auth/Postgres, Gemini, Meta Cloud API, and the current shadcn design system.

## 2. Current codebase assessment

| Area | Evidence inspected | Finding |
|---|---|---|
| Data | `src/db/schema/*`, `supabase/*.sql`, Drizzle config | Nine feature schemas; manual SQL files overlap migrations; no tenant/customer/booking/ledger/outbox model |
| APIs | all `src/app/api/**/route.ts` | CRUD is broad and mostly synchronous; inconsistent validation and workflow enforcement |
| Auth | `src/lib/auth/*`, middleware/proxy, agents API | role/permission checks exist; no row ownership or tenant boundary; portal keyed by email |
| Intake | `src/lib/crm/intake.ts`, enquiry action | phone dedupe only among open leads; manual lead creation bypasses intake automation |
| Messaging | WhatsApp webhook/settings/send and schemas | good verification/idempotency; no durable queue, retry ledger, DLQ, template governance |
| AI | Gemini helper, lead AI, inbox AI | constrained JSON and bounded context; AI can mutate authoritative lead stage; no eval/cost/prompt registry |
| UI | admin pages/components, public pages, portal | usable feature islands; no unified customer/booking workspace or persona dashboards |
| Testing | `tests/*.test.ts`, scripts | 10 focused unit tests; no integration, DB, authz, concurrency, workflow, finance, portal, or E2E coverage |

## 3. Product vision and boundaries

TravelDesk should be the operational system of record for a travel agency from first contact through quote, booking, fulfilment, visa work, money movement, and retention. It should manage internal staff and B2B partners without becoming a general ERP, accounting package, GDS, payment processor, document editor, or autonomous travel agent. Those remain integrated systems; TravelDesk stores their references, snapshots, decisions, attempts, and reconciled outcomes.

### Current architecture

```mermaid
flowchart LR
  Web[Public web + enquiry] --> Next[Next.js 16 app]
  Staff[Admin / agent UI] --> Next
  Portal[Customer portal] --> Next
  Meta[Meta WhatsApp] --> Hook[Webhook route]
  Hook --> After[Next after() callback]
  After --> DB[(Supabase Postgres)]
  After --> Gemini[Gemini API]
  After --> Meta
  Next --> Auth[Supabase Auth]
  Next --> DB
  Next --> Gemini
  Next --> Meta
```

- Deployment is a modular-looking Next.js monolith, but domain boundaries are feature folders rather than enforced aggregates.
- Server routes use direct Postgres through Drizzle; Supabase RLS is enabled without policies, intentionally blocking direct REST access.
- `canAccess()` grants coarse permissions. An agent with lead read/write permission can see or mutate all leads.
- Background webhook processing uses `after()` without first committing a durable job. A crash after HTTP 200 can lose work.
- Dashboard calculations load whole tables and compute totals in memory; pipeline value includes inappropriate states.

## 4. User roles and personas

The current roles are `user`, `agent`, and `admin`. The target authorization model keeps these login categories but adds organization-scoped personas: owner/executive, sales manager, sales agent, operations specialist, visa specialist, finance user, B2B manager/partner agent, and customer. A person may hold multiple staff memberships; permissions must derive from membership, role, branch/team, record ownership, and temporary delegation—not from a global role string alone.

## 5. Complete module inventory

Implemented modules are: public marketing/packages/enquiry; Supabase authentication; admin shell/dashboard; staff agents; leads; follow-ups; shared WhatsApp inbox; Gemini chatbot and lead insights; package catalog; traveler groups/travelers/doc metadata; visas/checklists; rudimentary trips; customer portal; SQL setup/seed scripts. Missing modules are: organizations/teams, customer 360, enquiry/opportunity separation, suppliers/contracts, quote versions, reservations/bookings, finance ledger, B2B partners, consent/preferences, durable jobs/outbox, notifications, audit/privacy operations, and trusted reporting.

### Current domain model and gaps

| Current entity | What it does now | Missing production boundary |
|---|---|---|
| `users`, `admins`, `agents` | authentication profile and coarse role | organization, branch, team, manager, employment state, scoped grants |
| `leads` | contact + enquiry + opportunity | customer, contact, enquiry, opportunity, assignment, consent, lost reason, multiple trips |
| `follow_ups` | scheduled task-like rows | owner, queue, SLA, recurrence, dependency, escalation, reminders |
| `packages` | retail package blob and price | products, departures, components, suppliers, contracts, seasonal costs/margins |
| `traveler_groups`, `travelers` | party and traveler PII | stable customer/booking relationship, consent, retention, encrypted sensitive fields |
| `visa_applications` | visa record plus mutable percentage | traveler/case ownership, submission events, appointments, fees, decisions, document versions |
| `trip_workflow` | proposal/accepted/booked/paid flag | quote versions, line items, booking, reservations, invoice/payment/refund/cancellation |
| WhatsApp tables | message/event/AI state | conversation participants, templates, consent windows, delivery attempts, provider reconciliation |

Target bounded contexts: Identity & Organization; CRM; Work Management; Communications; Catalog & Suppliers; Quoting; Booking & Fulfilment; Visa Operations; Finance; B2B Partners; Customer Portal; Automation & Audit; Reporting.

### Five traced customer journeys

### 5.1 New website enquiry

Current: authenticated user submits `/enquire` → server action validates → `captureEnquiry()` takes a phone advisory lock → creates `leads` + follow-up. Gap: anonymous acquisition is impossible; no customer/contact/enquiry record, consent, attribution detail, territory assignment, SLA clock, or durable automation event. Manual lead POST bypasses this path.

Target: capture consent and attribution → upsert customer/contact via deterministic and reviewable matching → create immutable enquiry → create opportunity → assignment rule → SLA task → acknowledgement → qualification → quote.

### 5.2 Repeat customer

Current: normalized phone reuses only an existing open lead. A customer returning after a won/lost lead becomes an unrelated lead; portal data is joined by email. Gap: no lifetime history, household/travel-party graph, preferences, prior documents, value, or safe merge.

Target: stable customer/contact ID → new enquiry and opportunity linked to history → dedupe suggestion/merge audit → surface preferences, prior travelers, trips, consent, and lifetime value.

### 5.3 B2B partner booking

Current: no partner, partner user, credit policy, negotiated rate, commission, booking ownership, or statement entity. This journey is not implementable.

Target: partner account/user → credit and contract validation → partner quote/rate plan → approval if margin/credit exception → booking → voucher/invoice → commission and statement reconciliation.

### 5.4 Visa-only customer

Current: staff creates a visa application containing duplicated identity/phone/passport values; checklist completion changes the displayed percentage. Gap: no stable customer/traveler owner, file upload flow, appointment/submission/decision events, payment, or government-status distinction.

Target: customer + traveler → visa case → document requests/versioned uploads → review → appointment/submission → external tracking → decision → delivery and retention workflow.

### 5.5 Cancelled booking with partial payment

Current: impossible. `trip_workflow.stage` can be set to paid without a payment record; no partial payment, cancellation policy, supplier penalties, credit note, refund, or reconciliation.

Target: booking cancellation request → policy snapshot and supplier penalty collection → approval → cancellation entries → credit note/refund allocation → supplier/customer settlement → immutable audit and financial reconciliation.

## 6. Domain model and ER diagram

The target domain model is shown below and must preserve explicit boundaries between identity, demand, commercial offer, fulfilment, regulatory work, and money. The following architecture supports that model.

### Target architecture

```mermaid
flowchart TB
  Channels[Web / Portal / WhatsApp / Email / Staff] --> App[Next.js modular monolith]
  App --> Auth[Supabase Auth]
  App --> PG[(Postgres system of record)]
  PG --> Outbox[(Transactional outbox)]
  Outbox --> Worker[Durable job workers]
  Worker --> Meta[Meta Cloud API]
  Worker --> Mail[Email provider]
  Worker --> AI[Gemini gateway]
  Worker --> Notify[In-app notifications]
  Worker --> Audit[(Attempts + audit + metrics)]
  App --> Objects[Private object storage]
```

Use domain services to own transitions; route handlers authenticate, authorize, validate, and call services. Every state change and its outbox events commit in one transaction. Workers claim jobs with leases, idempotency keys, exponential backoff, attempt history, and DLQ. Provider webhooks update provider facts but never bypass domain transition rules.

### Proposed database architecture

```mermaid
erDiagram
  ORGANIZATION ||--o{ BRANCH : has
  ORGANIZATION ||--o{ STAFF_MEMBERSHIP : employs
  BRANCH ||--o{ TEAM : has
  CUSTOMER ||--o{ CONTACT : has
  CUSTOMER ||--o{ ENQUIRY : submits
  ENQUIRY ||--o| OPPORTUNITY : creates
  OPPORTUNITY ||--o{ QUOTE : receives
  QUOTE ||--|{ QUOTE_VERSION : versions
  QUOTE_VERSION ||--|{ QUOTE_LINE : contains
  SUPPLIER ||--o{ SUPPLIER_PRODUCT : provides
  SUPPLIER_PRODUCT ||--o{ QUOTE_LINE : prices
  QUOTE_VERSION ||--o| BOOKING : converts
  BOOKING ||--|{ RESERVATION : fulfils
  BOOKING ||--o{ TRAVEL_PARTY_MEMBER : includes
  TRAVELER ||--o{ TRAVEL_PARTY_MEMBER : joins
  TRAVELER ||--o{ VISA_CASE : owns
  BOOKING ||--o{ INVOICE : bills
  INVOICE ||--o{ PAYMENT_ALLOCATION : allocated
  PAYMENT ||--o{ PAYMENT_ALLOCATION : funds
  PAYMENT ||--o{ REFUND : reverses
  CUSTOMER ||--o{ CONVERSATION : participates
  CONVERSATION ||--o{ MESSAGE : contains
  CUSTOMER ||--o{ TASK : concerns
  ORGANIZATION ||--o{ OUTBOX_EVENT : emits
  ORGANIZATION ||--o{ AUDIT_EVENT : records
```

All business tables require `organization_id`, UUID PK, timestamps, creator/updater, and optimistic `version`. Monetary values use integer minor units plus ISO currency. Sensitive traveler/passport data is encrypted or tokenized, access logged, and retention-classified. Add unique provider IDs and idempotency keys. Prefer append-only `*_events`, quote versions, journal/payment allocations, and audit events over overwriting history.

Migration sequence: introduce new tables alongside current ones → dual-write behind services → backfill and reconciliation report → switch reads by feature flag → freeze legacy writes → remove only after retention window. Never use `drizzle-kit push` in production; generate versioned migrations with forward/backfill/rollback notes.

## 7. End-to-end business workflows

The five traced journeys in §5 and the complete catalogue in §9 are normative workflow requirements. Each implementation must meet the definition of done in §20; a page or CRUD endpoint alone is not completion.

## 8. Entity state machines

| Aggregate | States and permitted transitions | Guard / reversal |
|---|---|---|
| Enquiry | received → acknowledged → triaged → qualified / disqualified / duplicate → converted | duplicate merges reference canonical record; never delete source |
| Opportunity | new → contacted → qualified → quoting → negotiation → won / lost / dormant | lost requires reason; reopen creates event |
| Quote version | draft → internal_review → sent → viewed → accepted / rejected / expired / superseded | accepted version immutable; change creates a version |
| Booking | pending → confirmed → in_progress → completed; pending/confirmed → cancellation_pending → cancelled | cancellation requires policy and settlement snapshot |
| Reservation | requested → on_hold → confirmed / failed → cancelled | supplier reference required for confirmed |
| Visa case | draft → documents_pending → review → appointment → submitted → decision_pending → approved / rejected → delivered | checklist progress is derived, not a state |
| Invoice | draft → issued → partially_paid → paid / overdue → void | issued invoice immutable; correction via credit note |
| Payment | initiated → pending → succeeded / failed → partially_refunded / refunded | provider reconciliation controls success |
| Task | open → in_progress → waiting → completed / cancelled; overdue is derived | completion requires outcome where configured |
| Message | queued → sending → sent → delivered → read; any pre-final → failed | retries create attempts; provider IDs idempotent |
| Staff membership | invited → active → suspended → deactivated | deactivation revokes sessions and assignments |

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InternalReview
  InternalReview --> Draft: changes requested
  InternalReview --> Sent: approved
  Sent --> Viewed
  Sent --> Expired
  Viewed --> Accepted
  Viewed --> Rejected
  Sent --> Superseded: new version
  Viewed --> Superseded: new version
  Accepted --> [*]
```

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Confirmed: reservations confirmed
  Pending --> CancellationPending
  Confirmed --> InProgress
  Confirmed --> CancellationPending
  CancellationPending --> Cancelled: settlement approved
  CancellationPending --> Confirmed: request withdrawn
  InProgress --> Completed
```

## 9. Automation matrix

### Complete workflow catalogue

Every row follows this 19-field contract: **objective; primary actor; entry; trigger; required data; validations; transitions; records; events; tasks; notifications; metrics; human approval; failures; reversals; audit; UI; status; acceptance**. “Service” means a transactional domain service, not route-local mutations.

| ID / workflow | Compact 19-field specification |
|---|---|
| WF-01 Web enquiry | Convert demand; customer; form; submit; identity/trip/consent/UTM; validate/contact dedupe; received→acknowledged; customer/contact/enquiry/opportunity; enquiry.received; SLA task; acknowledgement+owner alert; response/conversion; duplicate review; spam/provider failure; merge/reopen; payload hash+actor; public form+lead timeline; **partial**; one canonical enquiry and queued ack |
| WF-02 WhatsApp enquiry | Capture inbound; customer; webhook; verified message; provider IDs/from/body/consent window; HMAC/idempotency/phone; received→triaged; conversation/message/enquiry; message.received; handoff task; ack/owner; reply latency/handoff; sensitive intent; retry/DLQ; replay safely; raw event+attempts; inbox; **partial**; no event lost after 200 |
| WF-03 Manual/referral lead | Record sourced lead; agent; quick create; save; contact/source/referrer/consent; duplicate and permission; received→triaged; same intake records; enquiry.received; qualification; optional ack; source conversion; merge approval; invalid contact; void/merge; actor+before/after; command palette; **partial**; same pipeline as web |
| WF-04 Dedupe/merge | Canonical identity; data steward; match queue; threshold; phones/emails/IDs/evidence; conflict and consent; candidate→confirmed/rejected; match/merge map; customer.merged; review task; steward alert; precision/recall; mandatory; false positive; unmerge ledger; field provenance; merge UI; **missing**; references resolve to canonical |
| WF-05 Assignment | Route work; sales manager; new opportunity; rules event; branch/skills/load/language; active capacity; unassigned→assigned; assignment history; opportunity.assigned; accept task; assignee alert; time-to-assign; override; no candidate; reassign; rationale; queue UI; **missing**; deterministic and explainable |
| WF-06 SLA/escalation | Protect response time; manager; assigned task; clock tick/event; priority/calendar; pause rules; open→due→breached; SLA clock; sla.breached; escalation; alerts; breach rate; override reason; scheduler outage; waive; timer audit; task queue; **missing**; repeatable breach handling |
| WF-07 Qualification | Establish fit; agent; assigned opportunity; interaction/form; dates/budget/travelers/intent; required questions; contacted→qualified/disqualified; qualification snapshot; opportunity.qualified; next action; customer update; qualification rate; manager for exceptions; incomplete inputs; reopen; score provenance; workspace; **partial**; reasoned transition |
| WF-08 Follow-up cadence | Sustain contact; agent/automation; qualified lead; due scheduler; channel/timezone/consent; frequency/window; scheduled→sent/completed/missed; task/message; followup.due; next task; reminders; completion/response; approval for bulk; provider failure; reschedule; attempts; task list; **partial**; no orphan or duplicate tasks |
| WF-09 AI lead summary | Assist agent; agent; lead workspace; request/message event; bounded history; schema/prompt/version/PII policy; pending→ready/failed; insight/version; ai.completed; review task if risk; toast; latency/cost/adoption; human owns authoritative changes; timeout/invalid JSON; regenerate; model/input hash; AI panel; **partial**; cited, versioned, non-authoritative |
| WF-10 Quote creation | Price itinerary; agent; qualified opportunity; command; itinerary/travelers/currency/rates; availability/margin/tax; draft→review; quote/version/lines; quote.created; supplier checks; reviewer alert; turnaround/margin; low margin; stale rate; new version; rate provenance; quote builder; **missing**; totals reproducible |
| WF-11 Quote approval | Control risk; manager; review quote; submitted; margin/discount/terms; thresholds; review→approved/rejected; approval; quote.approved; correction task; agent alert; approval time; required threshold; approver absent; resubmit; decision log; review UI; **missing**; separation of duties |
| WF-12 Quote send/view | Present offer; agent/customer; approved quote; send/view webhook; recipient/template/version; consent/expiry; approved→sent→viewed; delivery attempt; quote.sent/viewed; follow-up; link/owner alert; delivery/view rate; none; bounce; resend; attempts; portal preview; **missing**; immutable customer-visible version |
| WF-13 Quote accept/reject | Capture decision; customer; secure portal link; action; identity/version/terms; expiry and authorization; viewed→accepted/rejected; acceptance signature; quote.accepted; booking task; confirmations; acceptance rate; manual exception; race/expired; rescind policy; IP/time/terms hash; portal; **rudimentary**; exact version proven |
| WF-14 Supplier availability | Verify fulfilment; operations; quote/booking; request; supplier/product/dates/party; contract/capacity; requested→hold/failed; reservation/attempt; supplier.response; retry task; ops alert; confirm time/failure; exception; timeout; release hold; request/response; booking ops; **missing**; provider facts reconciled |
| WF-15 Booking conversion | Create obligation; ops; accepted quote; command; accepted version/customer/travelers; availability/deposit/terms; pending→confirmed; booking/reservations; booking.created; fulfilment tasks; confirmation; conversion/time; exception approval; partial supplier failure; cancel; snapshot; booking workspace; **rudimentary**; atomic trace to quote |
| WF-16 Traveler collection | Collect party data; customer/agent; booking; secure request; traveler identity/consent; ownership/completeness; requested→complete; traveler/party/doc requests; traveler.updated; reminders; progress alerts; completion time; guardian approval; upload failure; redact/correct; access log; portal; **partial**; stable booking ownership |
| WF-17 Visa case | Deliver visa service; visa specialist; eligible booking/standalone sale; case create; traveler/country/type/dates; eligibility/ownership; state machine §8; case/checklist/events; visa.created; document tasks; reminders; cycle/approval; exception approval; rejection/missing docs; resubmit/close; status evidence; visa workspace; **partial**; derived progress and history |
| WF-18 Document upload/review | Secure evidence; customer/specialist; document request; upload; file/type/owner/expiry; malware/MIME/size/access; requested→uploaded→approved/rejected; object/version/review; document.uploaded; review task; receipt/rejection; review time; specialist approval; scan failure; replace/version; download log; portal+reviewer; **missing**; private signed access only |
| WF-19 Invoice issue | Establish receivable; finance; confirmed booking; issue; legal entity/lines/tax/currency; numbering/tax/totals; draft→issued; invoice/lines; invoice.issued; collection task; customer notice; DSO; finance approval; numbering failure; credit note; immutable snapshot; finance UI; **missing**; balanced reproducible totals |
| WF-20 Payment/reconciliation | Record money; finance/system; invoice/payment webhook; provider/ref/amount/currency; signature/idempotency/allocation; initiated→succeeded; payment/allocation/attempt; payment.succeeded; exception task; receipt; success/unallocated; manual match approval; mismatch; reverse/refund; provider payload; ledger UI; **unsafe**; no stage-only payment |
| WF-21 Cancellation/refund | Reverse service safely; customer/ops/finance; booking request; command; policy/payments/supplier penalties; eligibility/approval/balance; cancellation_pending→cancelled; cancellation/credit/refund; booking.cancelled; supplier/refund tasks; notices; turnaround/leakage; approval thresholds; partial supplier response; withdraw/adjust; calculation snapshot; case UI; **missing**; reconciled customer/supplier balance |
| WF-22 Amend booking | Controlled change; agent/ops; confirmed booking; request; requested changes/rates; policy/availability/delta; confirmed→amendment_pending→confirmed; amendment/new quote/reservations; booking.amended; supplier tasks; revised docs; cycle/margin; approval; partial failure; abandon; before/after; booking UI; **missing**; versioned delta |
| WF-23 Departure operations | Prepare travel; ops; booked trip; scheduled offsets; documents/reservations/contacts; completion gates; confirmed→in_progress; checklist/vouchers; departure.ready; tasks; traveler alerts; readiness rate; waiver; missing voucher; rollback task; completion evidence; ops board; **missing**; no critical open item |
| WF-24 Post-trip/feedback | Retain customer; customer success; completed booking; completion event; contact/consent/trip; cooldown; completed→feedback_pending→closed; survey/activity; survey.sent; callback task; survey; NPS/repeat; detractor review; delivery failure; reopen; response history; customer timeline; **missing**; feedback tied to booking |
| WF-25 B2B onboarding | Govern partner; partner manager; application; submit; company/KYC/tax/credit/users; verification/duplicates; applicant→approved/suspended; partner/contracts/users; partner.approved; review tasks; decision; cycle/default; finance approval; failed KYC; suspend/reinstate; documents+decision; partner admin; **missing**; verified scoped account |
| WF-26 B2B booking/commission | Serve reseller; partner agent; partner portal; quote/book; contract/rates/credit/customer; limit/margin/ownership; quote→booking; booking/commission; partner.booking; approval task; confirmations; volume/margin; exception approval; credit breach; cancel/recalculate; contract snapshot; portal; **missing**; commission reproducible |
| WF-27 Consent/preferences | Respect communications; customer/staff; capture/change; event; channel/purpose/source/time; lawful basis; unknown→granted/withdrawn; consent event/current projection; consent.changed; suppression task; confirmation; opt-out rate; legal exception; provider lag; restore by new grant; immutable evidence; preferences UI; **missing**; send checks projection |
| WF-28 Staff lifecycle | Secure workforce; admin; invite/status action; command; org/role/scope/manager; segregation/licensing; invited→active→suspended/deactivated; membership/grants; staff.changed; reassignment; invite/security alert; activation/revocation; admin approval; auth failure; reinstate; actor/diff; admin UI; **partial**; sessions/scopes revoked |
| WF-29 Notification delivery | Reliable notice; system; domain event; outbox; template/locale/channel/recipient; consent/dedupe/window; queued→delivered/failed; notification/attempt; notification.*; retry task; fallback; latency/failure; bulk approval; provider outage; retry/cancel; payload hash; notification center; **missing**; observable idempotent delivery |
| WF-30 Data retention/DSAR | Minimize data; privacy admin; schedule/request; policy event; subject/classes/legal holds; identity/hold checks; open→approved→executed; request/deletion tombstones; privacy.executed; review tasks; receipt; completion SLA; dual approval; dependency failure; restore within window; evidence manifest; privacy console; **missing**; provable scoped erasure |
| WF-31 Reporting snapshot | Trust metrics; manager/system; schedule; job; event facts/dimensions/timezone; completeness/reconciliation; pending→published; snapshot/checks; report.published; anomaly task; alert; freshness/variance; finance signoff; late events; restate version; lineage; dashboards; **missing**; totals reconcile to source |

## 10. Manual versus automated responsibilities

The matrix below separates safe automation from decisions that require a human. Deterministic validation and record linking should be automatic; commercial, legal, financial, privacy, and ambiguous identity decisions retain explicit approval.

### Trigger/action matrix

| Trigger | Conditions | Automated actions | Human checkpoint | Idempotency / failure |
|---|---|---|---|---|
| enquiry.received | consent and valid contact | dedupe, assign, SLA task, acknowledgement | uncertain match | event ID; retry/DLQ |
| message.received | within service window, non-sensitive | classify, draft reply, update conversation | handoff/sensitive/low confidence | provider message ID |
| opportunity.assigned | active assignee | notify and start SLA | manager override | assignment version |
| task.due | incomplete | reminder then escalation | manager after breach | task+schedule key |
| quote.review_requested | margin below threshold | route approval | manager/finance decision | quote version |
| quote.sent | delivered | create follow-up and expiry job | agent changes cadence | quote version+recipient |
| quote.accepted | still valid | booking draft and availability checks | ops confirmation | acceptance ID |
| booking.confirmed | deposit/rules satisfied | invoice, traveler/document requests | finance/ops exceptions | booking event |
| invoice.overdue | balance > 0 | reminder cadence, account flag | collections action | invoice+cadence step |
| payment.succeeded | signature and unmatched event | allocate, receipt, booking balance | manual unmatched allocation | provider transaction ID |
| visa.document_uploaded | scan clean | review task and progress projection | specialist decision | document version |
| booking.cancel_requested | policy available | calculate estimate, collect supplier penalties | ops/finance approval | cancellation case ID |
| booking.completed | cooldown elapsed | feedback and repeat-sales task | detractor follow-up | booking+campaign |
| staff.deactivated | active | revoke sessions, pause/reassign work | admin confirms bulk reassignment | membership version |

Automation must never silently accept a quote, confirm supplier inventory, mark payment successful, approve a visa document, issue a refund, merge customers, or change legal consent. AI may recommend or draft; deterministic services and authorized humans own business truth.

## 11. Role-specific UI and dashboards

The target role dashboards are specified in §14 and the core workspaces in §13. Navigation, commands, metrics, and record visibility must be derived from scoped membership; hiding a button is not authorization.

### Cross-cutting authorization findings

| Severity | Finding | Required control |
|---|---|---|
| Critical | payment is a mutable workflow flag with no ledger/provider proof | disable stage-only payment; introduce payment/allocation/reconciliation records |
| Critical | no tenant/organization/record boundary | organization-scoped queries, membership grants, owner/team rules, negative auth tests |
| High | portal ownership is mutable email equality | customer-to-auth identity link, booking/customer FK, ownership service |
| High | passport and traveler PII is broadly queryable and duplicated | encrypt/tokenize, minimize, field-level access, access logs, retention |
| High | webhook acknowledges before durable work | persist inbox/outbox/job transaction before 2xx; retry and DLQ |
| High | broad PATCH/body spreading permits unsafe mutations | schemas, allowlists, transition commands, optimistic concurrency |
| High | no object-storage upload/access policy is implemented | private buckets, signed short-lived URLs, malware scan, ownership policies |
| Medium | agents with a permission can access every record | branch/team/owner scopes and reassignment audit |
| Medium | AI can auto-change sales stage | recommendation-only default; policy-gated commands and review |
| Medium | dev fail-open auth can mask defects | explicit local bypass flag, never NODE_ENV inference, startup guard |
| Medium | manual SQL and `db:push` lack controlled migration history | versioned reviewed migrations and drift checks |
| Medium | chatbot/device quota is bypassable and has limited abuse telemetry | server-side IP/device/user composite controls, privacy-safe hashes, alerts |

Apply deny-by-default at route and service layers. RLS can become defense-in-depth after tenant/customer claims and policies exist; do not expose tables directly merely because RLS is enabled. Add CSRF/origin controls where cookie-authenticated mutations apply, secret rotation, webhook replay windows, structured redaction, backups with restore drills, and incident runbooks.

## 12. AI integration architecture

- Create one AI gateway with prompt registry, schema version, model policy, timeout/retry budget, redaction, token/cost metrics, and trace ID.
- Store immutable `ai_runs`: purpose, model, prompt version, bounded input hash, output, citations to source record IDs, latency, tokens, cost, safety result, reviewer action.
- Lead summary should use a Breakcold-like compact panel: summary, intent, trip facts, risks, missing information, suggested next action, and one-click draft—each traceable to messages/tasks. Never fabricate a fact; label inference.
- Use retrieval only from organization-authorized records. Filter before retrieval, not after generation.
- Human approval is mandatory for outbound messages outside explicitly approved low-risk templates and for authoritative status, pricing, payment, refund, visa, consent, or merge actions.
- Build golden datasets for qualification extraction, summaries, handoff classification, and reply drafts. Gate releases on factuality, unsafe-action rate, PII leakage, refusal accuracy, latency, and cost.

## 13. Database migration roadmap

Migration order is expand → dual-write → backfill → reconcile → feature-flagged read cutover → freeze legacy writes → observe → contract. Each migration needs a versioned SQL artifact, ownership, expected runtime/locks, forward and rollback/roll-forward steps, a production-like rehearsal, and a reconciliation query. The detailed domain migration is in §7 and governed by TD-P0-07.

### UI changes delivered alongside migrations

Adopt a professional CRM information architecture rather than separate CRUD islands:

- **Global shell:** organization/branch context, search, command menu, notification center, role-aware navigation.
- **Customer 360:** identity, contacts/consent, enquiries, opportunities, conversations, travelers, trips, visas, finance, files, activity/audit.
- **Lead workspace:** inbox/timeline center, qualification and AI summary side panel, tasks/owner/SLA header, quote action rail.
- **Quote builder:** version compare, component pricing, margin warnings, approval, preview/send/view tracking.
- **Booking workspace:** overview, travelers, reservations, documents, visas, invoices/payments, amendments/cancellation, activity.
- **Operations boards:** assignment queue, supplier exceptions, departure readiness, visa queue, collections, automation failures.
- Use shadcn consistently: DataTable, Select, Command, Sheet, Dialog, Tabs, Skeleton, Sonner. Every mutation shows pending/success/failure, prevents duplicate submits, and gives a recoverable next action.

## 14. Backend and event architecture

The backend target is the modular monolith and transactional outbox shown in §6. Domain commands own transactions and emit versioned events; workers own external effects. Provider adapters translate but do not decide state. Queries use scoped repositories, pagination, projections, and database aggregation.

### Role-specific dashboard projections

| Persona | Primary dashboard |
|---|---|
| Owner/executive | booked revenue, gross margin, cash collected, pipeline by probability, cancellation/refund leakage, repeat rate |
| Sales manager | response SLA, assignment/load, stage aging, quote conversion, loss reasons, agent coaching queue |
| Agent | today’s tasks, unread conversations, assigned opportunities, due follow-ups, quotes awaiting action |
| Operations | bookings by departure, supplier holds/failures, traveler/document readiness, amendments/cancellations |
| Visa specialist | case stage/aging, missing documents, appointments/submissions, decisions, expiring passports |
| Finance | receivables, unapplied payments, overdue invoices, refunds, supplier payables, reconciliation exceptions |
| B2B manager | partner pipeline, credit exposure, booking volume, margin, commission statements, suspended accounts |
| Customer/partner | trips, quote decisions, traveler/doc requests, payments/invoices, visa milestones, support |

Every metric must define source events, state inclusion, currency/timezone, freshness, and drill-down. Replace full-table in-memory aggregation with indexed SQL/materialized snapshots.

## 15. Security audit

The severity-ranked findings are in §11. Critical and high items are release blockers. In addition to those controls, production requires the operational security controls below.

### Security observability and operations

- Correlate request, user, organization, domain command, event, job, provider attempt, and AI run IDs.
- Metrics: webhook lag/error, queue age, retries/DLQ, message delivery, SLA breach, quote/booking transition failure, reconciliation mismatch, AI latency/cost/factuality, portal authorization denials.
- Structured logs must redact tokens, message content by policy, passport data, and signed URLs.
- Add health/readiness checks for DB, auth config, storage, worker leases, Meta credentials, Gemini, and migration version.
- Alerts and runbooks: provider outage, webhook signature spike, queue backlog, duplicate payment, reconciliation variance, storage scan failure, elevated auth denial, backup failure.
- Establish PITR, encrypted backups, quarterly restore drills, RPO/RTO, deployment rollback, migration rollback/roll-forward, and feature flags.

## 16. Testing strategy

Current coverage validates selected redirect and WhatsApp parsing/signature/status behavior only. Required pyramid:

1. Unit: validators, money/tax, matching, state machines, permission predicates, SLA calendars, cancellation calculation.
2. DB/service integration against disposable Postgres: transactions, constraints, idempotency, optimistic locks, outbox atomicity, ledger balance.
3. Authorization matrix: every role × action × own/team/branch/other-org record; portal ownership and enumeration attacks.
4. Contract tests: Meta webhook payload versions/status ordering, Gemini schema/failure, payment/email/storage providers.
5. Concurrency/property tests: duplicate enquiries, simultaneous quote accept, webhook replay, payment replay, assignment races.
6. E2E: the five journeys in §5, including failure/reversal paths and accessible keyboard/mobile behavior.
7. Migration tests: clean install, production-like upgrade, backfill reconciliation, rollback/roll-forward, schema drift.
8. Security/performance: dependency/secret scans, upload abuse, rate limits, SQL query plans, pagination, load/soak, restore drill.

## 17. Production deployment requirements

- Separate preview/staging/production Supabase projects, Meta apps/numbers, Gemini credentials, storage buckets, and worker queues.
- Validate environment schema at startup; use workload identity or a secret manager; document rotation and emergency revocation.
- CI gates: install with approved dependency builds, typecheck, lint, unit/integration/E2E/security/migration tests, artifact provenance and schema drift.
- Deploy web and workers compatibly; canary high-risk consumers; use feature flags and backward-compatible expand/contract migrations.
- Configure custom domains/TLS, webhook reachability, rate limiting/WAF, regional/timezone rules, queue/DLQ monitoring and error tracking.
- Define SLOs, on-call ownership, provider escalation, incident classification, status communications, rollback and data-repair procedures.
- Enable PITR/encrypted backups and prove restore/RPO/RTO before launch. Document database, storage, Auth and provider recovery separately.
- Production launch requires the §19 P0 exit criteria and §20 definition of done.

## 18. Prioritised implementation backlog

Legend: P0 blocks production; P1 completes core sale/fulfilment; P2 scales operation; P3 optimizes; P4 differentiates. Status is based on repository evidence. In every task, **Files/modules** names existing relevant paths first and the expected affected modules second. All task headings below are actionable checklist items.

### - [ ] TD-P0-01 — Tenant and scoped authorization foundation
**Priority/status:** P0 / missing. **Problem:** coarse permission grants expose all records. **Solution:** organizations, branches, teams, memberships, scoped grants, central policy service and scoped repositories. **Files/modules:** new organization/auth schemas and services; `src/lib/auth/authorization.ts`; every admin API/query. **Dependencies:** identity migration. **Data:** add `organization_id`, owner/team/branch; backfill default org. **Automation:** staff lifecycle revokes/reassigns. **UI:** org/team/role admin. **Security:** deny-by-default, cross-org negative tests. **Acceptance:** no role can enumerate another scope; every mutation records actor/scope. **Tests:** policy matrix + API/DB integration. **Complexity:** XL.

### - [ ] TD-P0-02 — Stable customer identity and portal ownership
**Priority/status:** P0 / foundation implemented, cutover incomplete. **Problem:** email joins and lead-as-customer break ownership/repeat history. **Solution:** customer/contact/auth-identity model and ownership service. **Files/modules:** leads/travelers/visas/trip schemas, portal loaders, intake. **Dependencies:** P0-01. **Data:** backfill customers by reviewed phone/email matches; retain merge provenance. **Automation:** match-candidate queue. **UI:** Customer 360 and merge review. **Security:** portal queries require identity link and org/customer scope. **Acceptance:** email changes do not change access; repeat journey resolves customer. **Tests:** ownership, merge/unmerge, IDOR E2E. **Complexity:** XL.

Phase 2A identity foundation (2026-12-01): migration 0008 adds durable customers, shared contact evidence, explicit active Supabase-subject links and nullable lead/traveler-group/visa relationships without backfill. Deterministic normalization rejects ambiguous local phone values, identity resolution distinguishes exact/multiple/conflict/none/insufficient outcomes, admin-only linking fails closed, and creation/linking are transactionally audited without copying contact values. A read-only reconciliation report classifies legacy records and performs no writes. Disposable PostgreSQL verifies fresh install, synthetic 0000 upgrade, 24 integration tests and 16 authenticated route tests. TD-P0-02 remains open because portal/trip legacy email paths have not been cut over, reviewed relationships have not been applied, merge/unmerge and Customer 360 are deferred, and organization scope is not yet present.

### - [ ] TD-P0-03 — Financial truth and payment lockout
**Priority/status:** P0 / unsafe. **Problem:** `pay` marks a trip paid without evidence. **Solution:** invoice/payment/allocation/refund/credit-note model; remove direct paid transition; reconciliation service. **Files/modules:** trip API/actions, dashboard, new finance schemas/services/UI. **Dependencies:** booking model P1-04 may be introduced minimally first. **Data:** quarantine legacy paid flags for manual reconciliation. **Automation:** signed provider events, receipts, overdue jobs. **UI:** finance ledger and exceptions. **Security:** finance permission, dual approval for refund, immutable issued records. **Acceptance:** booking balance derives only from allocations and reconciles. **Tests:** replay, partial payment/refund, balanced ledger, concurrency. **Complexity:** XL.

### - [ ] TD-P0-04 — Durable events, jobs, and webhook inbox
**Priority/status:** P0 / missing. **Problem:** `after()` can lose acknowledged work. **Solution:** transactional webhook inbox/outbox, leased worker, attempts/backoff/DLQ/replay. **Files/modules:** WhatsApp route, AI/send helpers, new event/job schema and worker entrypoint. **Dependencies:** deployment worker process. **Data:** provider/event idempotency indexes and retention. **Automation:** all external side effects. **UI:** automation operations console. **Security:** signed payload retention/redaction and replay authorization. **Acceptance:** crash after 2xx loses no event; replay causes no duplicate effect. **Tests:** crash/replay/concurrency/provider outage. **Complexity:** L.

### - [ ] TD-P0-05 — Command validation and audited transitions
**Priority/status:** P0 / partial. **Problem:** broad PATCH/body spreading bypasses invariants. **Solution:** per-command schemas, allowlists, state-machine services, optimistic versions, immutable audit. **Files/modules:** all CRUD routes, especially visas/leads/travelers; shared validation/service layer. **Dependencies:** audit schema. **Data:** version columns, audit events, reason codes. **Automation:** transition events via outbox. **UI:** explicit commands and conflict recovery. **Security:** authorize command and record, not page. **Acceptance:** invalid/unauthorized transitions are impossible through APIs. **Tests:** transition table, fuzz validation, stale-write integration. **Complexity:** L.

Runtime-validation slice (2026-11-30): domain Zod schemas, strict mutation payloads, UUID parameters, structured validation errors, provider-tolerant webhook validation and complete Gemini output validation are implemented. Core lead, task, visa/document, workforce, traveler, conversation and temporary trip lifecycles now use explicit versioned commands with database-backed tests; this task remains open for authenticated route/IDOR coverage and remaining broad mutations.

Lead/follow-up command slice (2026-11-30): direct lifecycle PATCH fields are blocked; explicit transition services, required reasons/outcomes, row locking, expected versions, atomic task synchronization, history-preserving deletion lockouts and append-only audit events are implemented. Trip proposal/booking now share the lead transition policy, AI/WhatsApp cannot advance lead state, and unverified payment is denied.

Visa/document slice (2026-11-30): disposable PostgreSQL setup verifies migration installation, partial updates, rollback, audit atomicity and stale-write concurrency. Visa lifecycle, checklist review, traveler-document review, derived readiness, reviewer metadata and customer visibility now use explicit transactional commands. TD-P0-05 remains open because stable record-scoped authorization, external-auth route integration tests and unrelated broad mutations are not complete.

Workforce/traveler/conversation slice (2026-11-30): agent activation/suspension/reactivation and privilege changes, supported assignment reassignment, traveler-group lifecycle, parent-scoped traveler writes, conversation assignment/read/handoff/resolution, inbound idempotency/reopening, outbound actor attribution and derived inbox queues are command-driven and covered by PostgreSQL tests. TD-P0-05 remains open pending authenticated route/IDOR coverage and removal of remaining broad PATCH semantics outside these command domains. TD-P0-01 remains open because organization and assigned-record isolation are not implemented.

Booking/task-integrity slice (2026-11-30): proposal creation, revision, exact-version customer acceptance and booking confirmation are transactional domain commands. Booking atomically wins the lead, closes only obsolete sales work and creates three deterministic operational review tasks. Follow-ups distinguish sales, operations and uncertain legacy history; lead next-follow-up remains a sales projection. PostgreSQL tests cover revision/acceptance and booking/closure races, duplicate confirmation, classification policy and rollback. TD-P0-05 remains open for authenticated route/IDOR coverage and unrelated broad mutations. TD-P0-01, full quote/booking aggregates, supplier evidence and finance remain open.

Authenticated-route security slice (2026-12-01): 12 direct Next.js route-handler scenarios exercise database-backed admin, specialist, restricted, suspended, verified-customer, unconfirmed-customer and anonymous identities. They verify proposal/acceptance/booking boundaries, cross-customer isolation, nested traveler IDs, classified tasks, sensitive projections, settings/agent/AI lockouts, payment denial, failed-operation side effects and rejection of HTTP/environment attempts to activate the test seam. A test-only `AsyncLocalStorage` claim seam cannot be activated by HTTP or outside `NODE_ENV=test`; it is not a real Supabase session. Inbox detail projections were narrowed to remove internal lead/task/activity/message-attribution fields. CI runs route and PostgreSQL suites with disposable PostgreSQL. TD-P0-05 remains open for remaining generic mutations and real Supabase/browser verification; TD-P0-01 and TD-P0-02 remain open for organization/record scope and stable customer identity.

Immediate release blockers remain TD-P0-01 organization/record scope, TD-P0-02 stable customer identity, TD-P0-03 financial truth, TD-P0-04 durable delivery, TD-P0-06 private document/privacy controls, and the incomplete TD-P0-05 mutation inventory. Browser customer isolation requires local Supabase Auth. Full quote/booking guarantees depend on TD-P1-03/04; provider crash/replay guarantees depend on TD-P0-04.

Foundation-closure slice (2026-12-01): package creation is draft-only; edit and lifecycle commands are versioned and audited; retirement replaces deletion and automatically removes public visibility. Conversation notes now record staff author and atomic audit history without changing messaging state. Global messaging policy changes are versioned/audited, and new global/per-conversation automation defaults are disabled. Dashboard financial values now represent only estimated open pipeline, task timing is separated, visa percentages are labelled document readiness, quoted amounts are not presented as receipts, and legacy paid flags remain explicitly unreconciled. Migrations 0006/0007 preserve existing records and do not invent historical attribution. TD-P0-05 remains partial only for real Supabase/browser verification and future identity/organization-scoped command authorization; the bounded generic package/note/settings defects are resolved.

### Foundation checkpoint classification

- **Implemented and verified:** strict command schemas and lifecycle policies; optimistic versions; transactional audit for lead/task/visa/document/workforce/traveler/conversation/trip/package/global messaging operations; payment lockout; sensitive route projections; fail-closed synthetic auth seam; migration/drift/unit/build gates.
- **Implemented but incompletely verified:** authenticated route behavior uses synthetic claims rather than Supabase-issued sessions; package/note database and route regressions are implemented but require the disposable PostgreSQL host to execute after the current Podman UID-namespace restriction is removed.
- **Deferred architectural dependencies:** TD-P0-01 organization/record scope, TD-P0-02 ownership cutover/reviewed relationship migration, TD-P0-03 financial records, TD-P0-04 durable jobs/provider reconciliation, TD-P0-06 private document/privacy controls, and complete quote/booking aggregates.
- **Confirmed immediate blockers:** production release remains blocked by every open P0 dependency above. No newly discovered defect makes the existing bounded workflows unusable after this slice.

Public enquiry/chat abuse and delivery remain intake/TD-P0-04 work; portal Server Component IDOR and email-change behavior depend on TD-P0-02. Technical prerequisites for the next milestone are in `docs/customer-identity-handover.md`.

### - [ ] TD-P0-06 — Sensitive documents and privacy controls
**Priority/status:** P0 / missing. **Problem:** document metadata exists without safe upload/access lifecycle; PII is duplicated. **Solution:** private storage, versioned document requests, scanning, signed URLs, encryption/tokenization, retention/DSAR. **Files/modules:** traveler/visa schema, portal, storage service, privacy admin. **Dependencies:** P0-01/02. **Data:** sensitivity/retention/access log/document versions. **Automation:** scan, expiry and deletion jobs. **UI:** portal upload + review queue. **Security:** MIME/size/malware, field-level grants, download audit. **Acceptance:** unauthorized object access fails and every access is logged. **Tests:** IDOR, malicious upload, expiry/deletion. **Complexity:** XL.

### - [x] TD-P0-07 — Controlled migrations and production gates
**Priority/status:** P0 / completed 2026-11-29. **Problem:** overlapping SQL and `db:push` provided no reliable upgrade history. **Solution:** the current schema is committed as a versioned Drizzle baseline; migration order, metadata and checksums are verified; CI detects schema drift; the runner uses a PostgreSQL advisory lock and release-bound production approval; unsafe push is non-production-only. **Files/modules:** `drizzle/*`, `scripts/db/*`, `tests/migration-safety.test.ts`, `.github/workflows/quality.yml`, `package.json`, `.env.example`, `README.md`, `docs/setup.md`, `docs/database-migrations.md`. **Dependencies:** none. **Data:** Drizzle migration journal and operational manifest; no business data changed. **Automation:** CI validates drift, types, lint, tests and build. **UI:** none. **Security:** database secrets remain server-side; production execution fails closed without matching release approval. **Acceptance:** clean migration and idempotent second deployment passed against disposable PostgreSQL 17 with 19 expected public tables; existing-database reconciliation and rollback/roll-forward procedures are documented. **Tests:** migration integrity, checksum tampering, missing/wrong approval, production push rejection, clean install, no-op redeployment, typecheck, lint, application tests and production build passed. **Complexity:** M.

### - [ ] TD-P1-01 — CRM customer/enquiry/opportunity separation
**Priority/status:** P1 / missing. **Problem:** `leads` conflates four concepts and manual intake differs. **Solution:** customer/contact/enquiry/opportunity aggregates and one intake service for all channels. **Files/modules:** lead schema/APIs/UI, `intake.ts`, inbox, dashboard. **Dependencies:** P0-01/02/04. **Data:** backfill with source links; retain legacy ID map. **Automation:** assignment/SLA/ack. **UI:** Customer 360 + lead workspace. **Security:** owner/team scope and consent. **Acceptance:** all three intake channels produce equivalent records/events. **Tests:** five intake/dedupe scenarios. **Complexity:** XL.

### - [ ] TD-P1-02 — Unified work management
**Priority/status:** P1 / partial. **Problem:** follow-ups lack ownership, SLA, queues, recurrence, dependency. **Solution:** task aggregate with types, assignee/team, due calendar, outcomes and escalation. **Files/modules:** follow-ups schema/API/UI, automation consumers. **Dependencies:** P0-01/04. **Data:** migrate follow-ups to tasks. **Automation:** reminders/escalations/next-best task. **UI:** personal/team queues and calendar. **Security:** scoped assignment/visibility. **Acceptance:** no workflow creates orphan/duplicate tasks. **Tests:** scheduler, reassignment, recurrence, timezone. **Complexity:** L.

### - [ ] TD-P1-03 — Versioned quotation and approval
**Priority/status:** P1 / missing. **Problem:** proposal is a JSON blob with no version, cost, margin, approval or view proof. **Solution:** quote/version/line/rate/approval/acceptance aggregates. **Files/modules:** replace trip propose path; new builder/portal preview/services. **Dependencies:** customer/opportunity and catalog baseline. **Data:** migrate legacy itineraries as v1 snapshots. **Automation:** approval, expiry, delivery/view follow-up. **UI:** builder, diff, approval, secure acceptance. **Security:** signed access, separation of duties. **Acceptance:** accepted version is immutable and totals reproduce. **Tests:** pricing, version races, expired links, authorization. **Complexity:** XL.

### - [ ] TD-P1-04 — Booking, reservations, amendment, cancellation
**Priority/status:** P1 / rudimentary. **Problem:** one row cannot represent fulfilment or reversals. **Solution:** booking aggregate, supplier reservations, traveler party, amendment/cancellation cases and policies. **Files/modules:** trip schema/API/page/portal; operations workspace. **Dependencies:** P1-03, finance. **Data:** convert accepted/booked rows with reconciliation queue. **Automation:** supplier checks, departure readiness, cancellation settlement. **UI:** booking workspace/ops board. **Security:** command scopes and approval thresholds. **Acceptance:** partial supplier failures and cancelled partial-payment journey reconcile. **Tests:** lifecycle/concurrency/reversal E2E. **Complexity:** XL.

### - [ ] TD-P1-05 — Visa case lifecycle
**Priority/status:** P1 / partial. **Problem:** mutable progress/status and duplicated PII do not model visa operations. **Solution:** traveler-linked cases, state events, checklist templates, appointments, submissions, decisions, fees. **Files/modules:** visa schemas/APIs/UI/portal. **Dependencies:** P0-02/05/06. **Data:** link/backfill; preserve legacy status evidence. **Automation:** requests/reminders/escalation. **UI:** visa queue, case timeline, customer milestones. **Security:** specialist scope and sensitive-field controls. **Acceptance:** progress derives from checklist; every stage has evidence. **Tests:** visa-only journey and access matrix. **Complexity:** L.

### - [ ] TD-P1-06 — Supplier and product contracting
**Priority/status:** P1 / missing. **Problem:** packages lack component costs, availability, contracts, margins. **Solution:** suppliers, contacts, products, rate plans, seasons, contracts and reservation adapters. **Files/modules:** packages schema/API/UI, quote pricing. **Dependencies:** P0-01. **Data:** map package price to retail snapshot; seed representative suppliers/rates. **Automation:** rate expiry/availability alerts. **UI:** supplier/catalog workspaces. **Security:** cost/margin visibility restrictions. **Acceptance:** quote line records cost source and validity. **Tests:** seasonal pricing/currency/margin. **Complexity:** XL.

### - [ ] TD-P1-07 — Customer portal completion
**Priority/status:** P1 / partial. **Problem:** portal only reads email-linked records and accepts simple proposals. **Solution:** identity-linked portal for quote decisions, travelers, files, invoices/payments, visa milestones and support. **Files/modules:** `/portal`, auth callbacks, domain APIs. **Dependencies:** P0-02/06, P1-03/04/05, finance. **Data:** portal identity and notification preferences. **Automation:** secure invitations/reminders. **UI:** responsive accessible portal. **Security:** strict subject ownership, re-auth for sensitive actions. **Acceptance:** complete customer journey without exposing another customer. **Tests:** portal E2E/IDOR/accessibility. **Complexity:** XL.

### - [ ] TD-P2-01 — B2B partner CRM
**Priority/status:** P2 / missing. **Problem:** no reseller workflow. **Solution:** partner accounts/users/contracts/credit/rate plans/commissions/statements. **Files/modules:** new B2B schemas/services/admin/portal. **Dependencies:** auth, quote, booking, finance, catalog. **Data:** partner tenant relationship and contract snapshots. **Automation:** KYC, credit approval, statements. **UI:** partner admin/portal. **Security:** partner-customer isolation and credit approvals. **Acceptance:** WF-25/26 complete and auditable. **Tests:** partner authorization/credit/commission E2E. **Complexity:** XL.

### - [ ] TD-P2-02 — AI safety, evaluation, and lead copilot
**Priority/status:** P2 / partial. **Problem:** AI can mutate stage and lacks evaluation/cost governance. **Solution:** AI gateway and recommendation-only Breakcold-like summary/action panel. **Files/modules:** Gemini/lead-ai/inbox and new ai-runs/eval modules. **Dependencies:** events and Customer 360. **Data:** prompt/model versions, source citations, feedback, cost. **Automation:** safe async summaries/drafts. **UI:** compact insight panel with approve/edit/dismiss. **Security:** pre-retrieval auth and PII redaction. **Acceptance:** no authoritative mutation without policy/human; eval thresholds pass. **Tests:** golden set, injection, leakage, timeout/cost. **Complexity:** L.

### - [ ] TD-P2-03 — Role dashboards and trusted analytics
**Priority/status:** P2 / misleading. **Problem:** current in-memory metrics use weak definitions. **Solution:** event facts, documented semantic metrics, SQL/materialized snapshots and persona dashboards. **Files/modules:** admin dashboard, reporting schemas/jobs. **Dependencies:** domain models/events. **Data:** event facts and snapshot versions. **Automation:** scheduled refresh/anomaly alerts. **UI:** dashboards in §14 with drill-down. **Security:** scoped and margin-sensitive measures. **Acceptance:** finance/pipeline totals reconcile and freshness is visible. **Tests:** metric fixtures, timezone/currency, reconciliation. **Complexity:** L.

### - [ ] TD-P2-04 — Notification center and channel governance
**Priority/status:** P2 / missing. **Problem:** communication side effects lack unified consent/templates/attempts. **Solution:** notification orchestration, templates/locales, preferences, in-app center, WhatsApp window/template rules, email channel. **Files/modules:** WhatsApp, new communications services/UI. **Dependencies:** outbox and consent. **Data:** notifications/attempts/templates/preferences. **Automation:** retries/fallback/suppression. **UI:** notification center/template admin. **Security:** purpose-specific consent and template approvals. **Acceptance:** every outbound is attributable, suppressible and observable. **Tests:** consent/window/retry/localization. **Complexity:** L.

### - [ ] TD-P3-01 — Operational excellence and optimization
**Priority/status:** P3 / missing. **Problem:** no production SLOs, capacity controls, advanced retention or optimization. **Solution:** observability §15, forecasting, workload balancing, supplier scorecards, cohort/loss analytics. **Files/modules:** telemetry, ops console, reporting. **Dependencies:** stable events/metrics. **Data:** SLO and performance facts. **Automation:** anomaly/capacity alerts. **UI:** reliability and optimization dashboards. **Security:** redacted telemetry and restricted commercial metrics. **Acceptance:** runbooks and SLOs exercised; recommendations traceable. **Tests:** load/soak/chaos/restore drills. **Complexity:** L.

### - [ ] TD-P4-01 — Configurable multi-brand experience
**Priority/status:** P4 / missing; intentionally deferred. **Problem:** future agencies may need brand-specific portals and workflows, but building this before core boundaries would multiply risk. **Solution:** after P3, add versioned brand themes, approved workflow configuration and portal domains without allowing arbitrary code. **Files/modules:** current public/portal/admin shell; affected theming, configuration and deployment modules. **Dependencies:** all P0–P3 platform boundaries and tenant isolation. **Data:** brand profiles, domain verification and versioned workflow configuration. **Automation:** domain/certificate validation and safe config publication. **UI:** previewable brand/workflow editor. **Security:** CSP, domain ownership, configuration allowlists and tenant isolation. **Acceptance:** two brands can operate without data/style leakage and invalid workflows cannot publish. **Tests:** isolation, config validation, visual regression and rollback. **Complexity:** XL.

### Dependency-aware milestone plan

| Milestone | Exit criteria |
|---|---|
| **P0 — Make safe** | TD-P0-01…07 complete; stage-only payment disabled; durable webhook path; scoped authorization; private document controls; migration and critical test gates green |
| **P1 — Complete core workflow** | Customer/enquiry/opportunity, tasks, versioned quote, booking/reservations, finance, visa, supplier baseline, and portal support all five journeys |
| **P2 — Operate at scale** | B2B, AI governance, notification orchestration, role dashboards, assignment/SLA and automation console meet SLOs |
| **P3 — Optimize** | reliable profitability/cohort analytics, supplier scoring, workload optimization, mature observability and privacy operations |
| **P4 — Differentiate** | configurable workflows, multi-brand/white-label portal, advanced itinerary collaboration, predictive but human-governed recommendations |

Sequence caveat: finance is listed in P0 for safety and is also a dependency of the P1 booking journey. Implement a minimal correct ledger first, then expand invoicing/refunds during P1.

## 19. Architecture decision records

| ADR | Decision | Status / rationale |
|---|---|---|
| ADR-001 | Modular monolith before microservices | Proposed; preserves transactional consistency and current team velocity |
| ADR-002 | PostgreSQL is the business system of record | Proposed; providers are reconciled external facts, not primary workflow state |
| ADR-003 | Stable customer identity is separate from auth identity | Proposed; supports repeat customers, contacts and safe portal ownership |
| ADR-004 | Transactional outbox plus durable workers | Proposed; required for reliable side effects and replay |
| ADR-005 | Append/version financial, consent, accepted quote and audit facts | Proposed; avoids destructive history mutation |
| ADR-006 | Organization column and scoped policies on all business records | Proposed; model now even for a single launch tenant |
| ADR-007 | AI drafts/recommends by default | Proposed; authoritative commercial/legal/financial changes remain deterministic/human-approved |
| ADR-008 | Private object storage with application authorization | Proposed; sensitive documents never use public URLs |
| ADR-009 | Versioned migrations, no production `db:push` | Proposed; enables repeatable release and recovery |
| ADR-010 | Minor-unit money plus ISO currency | Proposed; prevents floating point and implicit-currency errors |

ADRs must be accepted by product, engineering, operations, security/privacy, and finance where relevant before dependent P1 implementation. Record alternatives, consequences, owner and review date when promoted from this planning table.

## 20. Definition of done

### Production-readiness definition

- The five journeys pass E2E including retry, failure, reversal, authorization and audit assertions.
- All business records are organization-scoped; portal access is stable-ID based; cross-scope tests are exhaustive.
- No external effect occurs without a durable idempotent job; DLQ replay is documented and tested.
- Payment, refunds, issued invoices, accepted quotes and consent are immutable/versioned facts.
- Sensitive files and fields are private, minimized, access-logged, retained and deleted by policy.
- Migrations, backups, restore, rollback, secret rotation, incident response and provider outage runbooks are exercised.
- SLOs exist for availability, webhook lag, queue age, response SLA, portal latency and reconciliation freshness.
- Dashboards reconcile to source facts; metric definitions, timezone, currency and freshness are visible.
- WCAG-oriented keyboard, focus, screen-reader, loading/error/empty states and responsive behavior pass review.
- No critical/high security finding remains open; dependency, static, secret and dynamic checks are release gates.

### Immediate next actions

1. Freeze new features that deepen `trip_workflow` or direct `leads` coupling.
2. Disable or feature-flag “Record full payment” until TD-P0-03 provides verified payment records.
3. Approve target organization/customer/event/finance models and the legacy backfill/reconciliation approach.
4. Implement TD-P0-07 first so every following schema change is controlled.
5. Deliver TD-P0-04 and move WhatsApp/AI sends onto durable jobs without changing the current inbox UX.
6. Deliver TD-P0-01/02/05 as a vertical authorization and Customer 360 slice, including negative tests.
7. Run a manual reconciliation export for all current `paid`, `won`, traveler-email and visa-email records before migration.
8. Establish weekly architecture acceptance using the milestone exit criteria, not feature-count progress.

### Decision log required before implementation

- Single company first or true multi-tenant SaaS; recommended: model tenancy now even if one organization launches.
- Accounting jurisdiction, tax rules, currencies, invoice numbering and payment provider.
- Supplier integration strategy: manual first, adapters later.
- Data residency, passport/document retention, legal hold and DSAR obligations.
- WhatsApp production business ownership, templates, consent policy and support escalation hours.
- Queue/worker hosting compatible with the deployed Next.js platform.
- Explicit AI risk appetite: recommended default is draft/recommend only.
