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

## Temporary compatibility and remaining domains

Trip proposal and booking use the lead policy and transaction, while the unverified legacy payment command is denied. Visa, document, agent, traveler-group and conversation lifecycle commands remain later Task 6 sub-slices. The audit table is append-only through application APIs and protected from direct client access by RLS, but privileged database administrators can still alter it; stronger tamper evidence is future work.
