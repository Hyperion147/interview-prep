# Runtime validation and API contracts

## Processing order

Protected mutations resolve authentication and permission before parsing a payload. They then validate route parameters and JSON, resolve the target through the authorized query boundary, enforce existing business preconditions, and mutate. The WhatsApp webhook is the exception: it verifies the raw-body HMAC before validating the provider payload.

## Validation boundaries

Domain schemas under `src/lib/validation` cover leads/enquiries, follow-ups, packages, trips, travelers/documents, visas/checklists, agents/permissions, conversations/automation, AI insight output, chat requests and WhatsApp webhooks. Schemas are strict for application commands, so unknown properties do not flow into database writes. Provider webhook objects are deliberately passthrough-compatible after their supported structural fields are checked.

Dynamic mutation identifiers are UUID-validated. JSON parsing is centralized in `parseJson`; malformed JSON and schema failures return the compatible `error` string plus `code: "VALIDATION_ERROR"` and value-free `fieldErrors`.

## Error convention

| Status | Meaning |
|---|---|
| 400 | Malformed JSON, route parameter or structurally invalid input |
| 401 | Authentication required |
| 403 | Authenticated identity lacks permission |
| 404 | Missing or intentionally concealed resource |
| 409 | Structurally valid command conflicts with current business state |
| 422 | Reserved for semantic business-rule violations where 409 is unsuitable |
| 429 | Rate limit exceeded |
| 500 | Unexpected internal failure |
| 502/503 | Provider failure or temporary unavailability |

The CRM request helper displays the first safe field message and retains the existing generic fallback. Submitted values, database details, stack traces and provider credentials are never included in validation errors.

## PATCH compatibility and remaining defects

Update schemas preserve omission separately from `null`, `""`, `0` and `false`; create defaults are not applied to PATCH input. Updated routes build allowlisted values instead of spreading an untrusted request. Some legacy PATCH endpoints still combine editable attributes with state transitions. They do not yet implement optimistic versions, a transition table, mandatory reason codes or immutable audit events. TD-P0-05 therefore remains open for Task 6.

Lead and follow-up transitions now use explicit commands, expected versions and transactional audit history. Known follow-up work:

- Continue replacing remaining non-domain settings with explicit, versioned commands; agent, traveler-group, traveler, conversation, visa and document lifecycle inputs are now strict command schemas.
- Add optimistic version checks to the remaining concurrency-sensitive aggregates.
- Keep the database-backed transaction and authenticated route suites green against an explicitly isolated `TEST_DATABASE_URL`.
- Replace mutable payment-stage handling with the approved finance workflow rather than treating request validation as payment verification.
- Add a typed startup environment schema after deployment-variable ownership and optional integration modes are finalized.

Trip commands are strict discriminated inputs. Proposal creation requires the expected lead version; revision and booking require the trip version; customer acceptance requires both the trip version and proposal revision. A structurally valid stale acceptance returns `409 STALE_VERSION`. Task creation accepts only `sales` or `operations`; `unclassified` is migration-only and cannot be selected by application clients.

## AI safety boundary

Gemini JSON is parsed as `unknown` and must satisfy the complete lead-insight schema before any insight, activity, task or lead update is persisted. Invalid JSON, unknown enum values, unexpected properties, excessive strings, unsafe traveler counts and invalid budgets fail safely. AI remains advisory; the existing automated lead-stage behavior is a documented governance risk pending the audited-transition task.

Authenticated route tests prove that forged task categories, generation keys, ownership emails, parent identifiers and stale aggregate versions do not bypass these schemas or domain commands. See `docs/authenticated-route-testing.md` for the boundary matrix and remaining browser/auth limitations.
