# Foundation closure checkpoint

## Scope

This checkpoint closes the bounded package, conversation-note, financial-label, AI-policy, WhatsApp-policy and dashboard-semantics work that can be completed before stable customer identity. It does not claim production readiness, tenant isolation, reconciled finance, private document storage or durable provider processing.

## Package lifecycle

Packages are created as drafts. Ordinary PATCH edits descriptive and commercial fields only and requires `expectedVersion`. Lifecycle changes use explicit commands:

| Current state | Command | Next state | Rule |
|---|---|---|---|
| draft, inactive | publish | active | becomes publicly listable |
| active | unpublish | inactive | removed from public listing |
| draft, active, inactive | retire | retired | reason required; historical row retained |
| retired | restore | draft | reason required; requires a new publish decision |

Commands lock the package, enforce optimistic concurrency and atomically write a sanitized audit event. Hard deletion returns `409 HISTORY_RETENTION_REQUIRED`. Public package queries select only the public contract and only `active` rows. Existing trip proposals contain their own itinerary, amount and target-date snapshot and are not rewritten when a package changes; there is currently no package foreign key on proposals.

## Internal conversation notes

Note creation is an append-only conversation-domain operation. It verifies the lead, records `created_by_auth_user_id` and `created_at`, and writes a `conversation_note` audit event in the same transaction. The audit event contains the lead reference and timestamp, not note text. Independent concurrent notes do not use an aggregate version and may both succeed safely.

Notes are stored only as internal `lead_activities`. They do not create WhatsApp messages, alter handoff/read/waiting state, change lead lifecycle, notify customers or invoke AI/provider code.

## Financial safety

TravelDesk still has no authoritative invoice, payment, allocation, refund or reconciliation record.

- `leads.estimated_value` is an estimated open-opportunity value, not revenue.
- `trip_workflow.total` is a quoted estimate/snapshot, not cash collected.
- `trip_workflow.due_at` is presented as a proposal target date, not a verified payment obligation.
- Booking confirmation is an internal workflow fact and does not prove supplier confirmation or payment.
- The legacy `pay` command remains rejected for every actor.
- Historical `paid` stages are labelled as legacy, unreconciled flags.
- Financial projections are queried only for identities with `finance:read`.

## AI capability inventory

| Capability | Classification | Persisted side effects |
|---|---|---|
| Public travel chatbot | information/draft response | daily quota only |
| Lead conversation summary | extraction and recommendation | insight snapshot/history and internal activity |
| Missing-detail task | low-risk automation | staff follow-up plus derived next-follow-up date |
| Suggested WhatsApp reply | draft generation | stored draft; provider send requires both policy switches and no handoff |
| Intent/sentiment/priority/score | recommendation | AI fields only |
| Extracted destination/budget/travelers/dates | unconfirmed suggestion | `lead_automation.extracted_details`; confirmed lead fields are not overwritten |

AI cannot call booking, payment, refund, supplier, visa/document approval, consent, permission or identity-merge commands. Output remains strictly validated. Customer content is untrusted; sensitive booking, supplier, payment, cancellation, visa, document, consent, legal and prompt-override language requires human handoff before automatic reply.

## WhatsApp automation

New global and per-conversation automation records default to disabled. Global policy changes require the dedicated permission, expected version and reason and write an atomic audit event. Per-conversation enablement is rejected while handoff is active. Missing global policy fails closed. Internal notes never enter the outbound path. Provider acceptance is `queued`; only provider webhooks advance sent/delivered/read/failed.

Consent records and durable jobs do not yet exist. Automatic outbound therefore remains deliberately narrow, and crash-after-acknowledgement/provider-reconciliation guarantees remain TD-P0-04.

## Dashboard metric contract

| Metric | Source/calculation | Semantics and exclusions | Permission |
|---|---|---|---|
| Total leads | count of `leads` | operational count, all states | lead read |
| Active enquiries | leads excluding won/lost | open CRM workload | lead read |
| Estimated open pipeline | sum `estimated_value` for non-won/non-lost leads | estimate only; excludes closed opportunities | finance read |
| Qualified/won/lost | lead status counts | workflow outcomes, not finance | lead read |
| Outstanding tasks | scheduled follow-ups | excludes completed/cancelled/missed | follow-up manage |
| Overdue | scheduled before local start of today | separate from upcoming | follow-up manage |
| Upcoming seven days | scheduled from today through seven days | excludes overdue | follow-up manage |
| Sales/operations work | scheduled task category | no title-based inference | follow-up manage |
| Internal bookings | trip stage booked | not supplier fulfilment or payment | trip read |
| Visa document readiness | derived approved required documents | not government progress/decision | visa manage |
| Public packages | active package status | retired/draft/inactive excluded | package manage/public active projection |

## Workflow integration

- Lead loss automatically cancels applicable sales work, preserves history, clears derived next follow-up and leaves closed value outside active pipeline.
- Proposal acceptance and booking preserve exact commercial snapshots, close obsolete sales work and create idempotent operations tasks; humans still publish, accept and confirm.
- Visa readiness follows reviewed evidence and never approves an application automatically.
- Agent suspension denies access and reassigns supported work without deleting history.
- Inbound WhatsApp updates queues and may force handoff; internal notes remain message-neutral.
- Package retirement automatically removes public visibility and retains the row/audit history.

## Remaining mutation classifications

- **Implemented here:** package lifecycle/delete boundary, conversation notes, versioned global messaging policy.
- **Minor limitation:** package catalogue has no historical version aggregate or supplier/availability model.
- **Stable identity dependency:** portal and visa/traveler ownership still join by email.
- **Organization-scope dependency:** permitted staff still see every record in the current database.
- **Finance dependency:** legacy paid flags cannot be reconciled without financial records.
- **Durable-worker dependency:** acknowledged WhatsApp processing and provider retries are not crash-durable.

