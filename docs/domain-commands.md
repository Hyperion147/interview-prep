# Domain commands and transition policy

## Command boundary

Ordinary PATCH requests edit allowlisted descriptive fields and require `expectedVersion`. Lifecycle properties, derived fields, versions and audit data are read-only. Commands run in domain services with row locks, conditional version updates, transactional side effects and an append-only `domain_audit_events` entry.

Stale versions return `409 STALE_VERSION`. Structurally valid but invalid transitions return `409 CONFLICT`. Successful commands advance the aggregate version. Audit entries store state summaries and reasons, not credentials, passports or message content.

## Lead transitions

| Current | Command | Next | Preconditions and effects |
|---|---|---|---|
| `new` | `mark_contacted` | `contacted` | Staff with lead write permission; activity and audit recorded |
| `contacted` | `qualify` | `qualified` | Staff confirmation; AI cannot perform it |
| `new`, `contacted`, `qualified`, `proposal_sent` | `close_lost` | `lost` | Reason required; pending/missed follow-ups cancelled atomically; next follow-up cleared |
| `lost` | `reopen` | `new` | Reason required; new work must be scheduled explicitly |
| `qualified` | proposal creation | `proposal_sent` | Valid future proposal, email and no existing trip; handled in the trip transaction |
| `proposal_sent` | booking confirmation | `won` | Existing accepted trip; handled in the trip transaction and cannot repeat |

Direct `won`, `lost`, `proposal_sent` and other status values are rejected by ordinary lead PATCH. Lead deletion is disabled to preserve customer and communication history. WhatsApp and Gemini no longer advance lead lifecycle state.

## Follow-up transitions

| Current | Command | Next | Preconditions and effects |
|---|---|---|---|
| — | `schedule` | `scheduled` | Valid schedule; audit entry; lead next action recalculated |
| `scheduled`, `missed` | `complete` | `completed` | Outcome required; completion timestamp recorded |
| `scheduled`, `missed` | `cancel` | `cancelled` | Reason required |
| `completed`, `cancelled`, `missed` | `reopen` | `scheduled` | Reason required; existing scheduled time retained |
| `scheduled`, `missed` | `reschedule` | `scheduled` | New timestamp and reason required |

Every command recalculates the linked lead's earliest scheduled follow-up. Follow-up deletion is disabled; cancellation retains history.
Transactions consistently lock linked lead rows before follow-up rows. Sales work targeting a `lost` or `won` lead is rejected. Operational work requires a linked lead whose trip is `booked`; it remains valid after the sales opportunity is won. `leads.nextFollowUpAt` is the earliest active sales task, never an independently editable operational deadline.

## Trip proposal and booking lifecycle

| Current facts | Command | Result and automatic effects |
|---|---|---|
| qualified lead, no trip | `create_proposal` | proposal revision 1, lead `proposal_sent`, versioned sales follow-up |
| proposed current revision | `revise_proposal` | revision increments, old follow-up completes, renewed follow-up is generated; accepted terms cannot be revised |
| proposed current revision, owning customer | `accept_proposal` | exact revision, customer actor and timestamp are recorded; an acceptance-review sales task is generated |
| accepted revision still current, eligible lead | `confirm_booking` | trip `booked`, lead `won`, active sales tasks complete/cancel, three operational review tasks are generated |

Every command locks `leads → trip_workflow → follow_ups`, checks optimistic versions, and audits within the same transaction. Stable `generation_key` values make generated work unique. Booking confirmation does not assert supplier availability, payment receipt, visa approval, or departure readiness. The `pay` command remains denied.

`follow_ups.category` is `sales`, `operations`, or `unclassified`. New manual tasks may be sales or operations; historical rows remain `unclassified` because titles are not reliable evidence. Lead loss cancels active sales tasks only. Booking preserves completed sales history and unrelated operational/unclassified work.

## Visa application transitions

Visa lifecycle, document readiness, and customer visibility are separate. `visa_applications.status` is the authoritative operational stage; checklist review rows are the authoritative readiness source; `customer_visible` is a deliberate publication decision. Completing documents never records a submission or government decision.

| Current | Command | Next | Preconditions and effects |
|---|---|---|---|
| `draft`, legacy `processed`/`published` | `request_documents` | `document_collection` | Human starts collection; legacy values remain readable during migration |
| `document_collection` | `begin_internal_review` | `internal_review` | At least one required item; none missing/rejected |
| `internal_review` | `mark_ready_for_submission` | `ready_for_submission` | Every applicable required item approved |
| `ready_for_submission` | `record_submission` | `submitted` | Human evidence/reference required; submission timestamp recorded |
| `submitted`, `awaiting_decision` | `record_decision` | `approved` or `rejected` | Human evidence/reference required |
| `approved`, `rejected` | `complete` | `completed` | Reason required |
| any stage | `publish` / `unpublish` | unchanged | Only customer visibility changes; unpublish requires a reason |

Application PATCH edits descriptive fields only and checks `expectedVersion`. Deletion is disabled to retain operational history.

## Visa checklist and traveler-document review

Checklist states use `missing → uploaded → under_review → approved/rejected`. A rejected item may be recorded as received again; approved or rejected items may explicitly request replacement. Traveler-document metadata follows the same review path from `requested`, with an additional explicit `expired` transition. Recording receipt describes metadata only—it is not proof of secure upload or independent verification.

Rejection/replacement/expiry commands require a reason. Approval and rejection persist the reviewing auth user and timestamp. Audit rows preserve prior states and reasons. Application/checklist transactions lock the visa row first and checklist row second, preventing readiness races.

Readiness is `approved applicable required items / total applicable required items`. Optional and `not_required` items do not block or inflate it; rejected items are incomplete; an empty checklist is 0% and not ready. Cached `progress` and `document_status` are updated atomically and cannot be PATCHed.

## Temporary compatibility and remaining domains

## Workforce lifecycle and assignments

| Current | Command | Next | Effects |
|---|---|---|---|
| `invited` | `activate` | `active` | Agent may authenticate according to granted permissions |
| `active` | `suspend` | `suspended` | Access is denied immediately; traveler groups and conversations are reassigned to an explicitly selected eligible agent or returned to unassigned queues |
| `suspended` | `reactivate` | `active` | Reason required; work is not silently reassigned back |
| any | `update_permissions` | unchanged | Admin-only, reason and expected version required; self-escalation rejected |

Agent deletion is disabled. Assignment targets must be active and have the permission required by the assigned resource. Suspension and assignment lock the agent before assigned resources, so a concurrent assignment cannot leave active work owned by a suspended agent. Supabase session revocation is not available here; application authorization denies suspended identities on their next request.

## Traveler-group lifecycle

`prospect → active → completed` models normal operations. `prospect` or `completed` may be archived to legacy `cancelled`; archived groups restore to `prospect`. Archival is blocked by supported active trip workflows or unresolved document metadata. Visa ownership still relies on email compatibility and is not treated as a reliable archival dependency. Group profile PATCH cannot change status or assignee.

Individual traveler writes require the parent group ID and optimistic version. Cross-group writes return not found. Primary travelers and travelers with document or visa-checklist history cannot be deleted.

## Conversation lifecycle

Conversation stage (`open`/`done`), assignment, unread state, customer-waiting state, handoff, automation eligibility and provider delivery status remain distinct. Explicit commands assign, unassign, mark read/unread, request/accept handoff, resolve/reopen and set importance. An inbound message reopens a resolved conversation and may request handoff without changing the lead lifecycle. Duplicate provider messages do not increment versions or create duplicate audit events.

Outbound API acceptance is stored as `queued`; Meta delivery webhooks advance it to `sent`, `delivered`, `read` or `failed`. The sending staff identity is recorded. Failed attempts are retained, but a transactional outbox remains future work.

Trip proposal and booking use the lead policy and transaction, while the unverified legacy payment command is denied. Lead, follow-up, visa, document, agent, traveler-group and conversation command slices are implemented. The audit table is append-only through application APIs and protected from direct client access by RLS, but privileged database administrators can still alter it; stronger tamper evidence is future work.

## Package and messaging-policy commands

Packages use `draft → active → inactive` for publication and a terminal-looking but reversible `retired` state. Publish, unpublish, retire and restore are explicit versioned commands; retirement/restoration require reasons. Restore returns to draft so public visibility always requires a new publish decision. Ordinary edits cannot change lifecycle, and deletion is disabled.

Conversation notes are append-only domain operations with actor attribution and atomic audit insertion. They deliberately do not advance the conversation version because independent notes commute. Organization-wide WhatsApp automation changes do require an expected version and reason because conflicting policy changes must not silently overwrite each other.

## Customer identity operations

Customer creation accepts optional unverified contact evidence and writes sanitized audit history atomically. Shared contacts are permitted and never merge customers. Authentication linking and revocation are explicit administrator operations; active Supabase subjects are database-unique, conflicting claims fail closed, and retries for the same customer are idempotent. Relationship backfill is not a migration side effect and requires a separately reviewed command.
