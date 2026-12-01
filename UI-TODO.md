# TravelDesk UI implementation roadmap

> Status updated 1 December 2026. UI-01 is complete. UI-02A implementation correction is complete but manual visual acceptance remains pending; UI-02B is preserved as implemented with its separate interaction acceptance gate. Later slices remain unimplemented. No item is complete merely because a related API or page exists. Backend dependencies refer to the existing `TODO.md` roadmap.

## Priority model

- **P0:** required to make existing workflows reliably usable.
- **P1:** high-value workflow integration after shared foundations.
- **P2:** refinement or backend-dependent expansion.

## UI-01 — Audit and architecture

**Priority/status:** P0 / completed by documentation only.

Deliverables: `docs/ui-ux-audit.md`, `docs/design-system.md`, and this roadmap. Validate route inventory, persona/job, supported commands, missing context, responsive/accessibility risks, and backend boundary.

Acceptance:

- Every current page route is covered.
- Implemented, partial, and missing backend capabilities are distinguished.
- Target IA and shared workspace patterns are documented.
- No application/domain/database code changes are included in this task.

## UI-02 — Shared design system and application shell

**Priority:** P0. **Dependency:** existing permission registry and auth layout only.

### UI-02A: tokens and primitives — implementation correction completed; manual visual acceptance pending

- Normalize CRM typography, spacing, surfaces, borders, radii, semantic colours, and focus states.
- Add shared `WorkspaceHeader`, `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingRows`, `CommandDialog`, `SideSheet`, and `ActivityTimeline` primitives using the existing stack.
- Centralize domain-state labels/tones without changing domain values.

Acceptance:

- No feature file needs arbitrary status colours for migrated states.
- Primitives support keyboard focus, accessible name/description, disabled and pending states.
- Story/example or test fixture demonstrates loading, empty, error, permission, and conflict variants.
- No new runtime UI dependency unless existing Base UI cannot meet a documented need.

Implemented:

- semantic CRM theme tokens, Badge variants, pending Button presentation, and focused/selected table rows;
- shadcn/Base UI Dialog, Sheet, DropdownMenu, Breadcrumb, Alert, Separator, ScrollArea, and Tooltip primitives;
- `WorkspaceHeader`, `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingRows`, `CommandDialog`, `SideSheet`, and `ActivityTimeline`;
- bounded Packages proof with compact filters, shared states, Sheet editor, and reasoned retire/restore dialog;
- pure tests for status mapping, unknown-state safety, semantic variants, and required command input.

Verification: migrations/drift, TypeScript, ESLint, 58 unit/policy tests, 24 PostgreSQL integration tests, 16 authenticated-route tests, production build, and whitespace checks passed. No database, API, permission, or domain-service change was made. Manual browser visual/keyboard review remains open because browser access was unavailable and no component/browser harness exists.

UI-02A.1 correction implemented:

- removed the hardcoded white Select surface in favor of the scoped background token;
- consolidated Packages summary/filter/count hierarchy into one compact operational surface;
- added responsive image-led package cards, semantic status placement, approved typography scales, and a single action menu;
- grouped the existing editor fields into meaningful sections with consistent controls, a wider desktop Sheet, resizable text areas, sticky actions, and preserved validation values;
- retained retire/restore command behavior, expected versions, reasons, permissions, and API contracts;
- documented—not broadly rewritten—the extensive feature-local colours and containers remaining in legacy admin pages.

Browser access remained unavailable. Manual review is required at `/admin/packages` at 320, 375, 768, 1024, and 1440 CSS px, including keyboard/focus behavior, long content, action menus, Sheet scrolling, validation preservation, dialog placement, and horizontal overflow. Do not mark UI-02A accepted until the maintainer approves the rendered result.

### UI-02B: responsive shell — implemented, pending manual interaction sign-off

- Replace horizontal mobile admin navigation with an accessible sheet/menu.
- Preserve permission-filtered groups, current route, customer-site link, and sign-out.
- Add consistent content canvas and page header slots.

Acceptance:

- Keyboard can enter/exit navigation and reach every permitted route.
- At 320, 768, 1024, and 1440 CSS px there is no page-level horizontal overflow.
- Hidden routes remain inaccessible and absent from navigation.
- Auth/session loading does not reintroduce prerender instability.

Implemented:

- compatible `base-nova` shadcn Sidebar foundation with 224px expanded and 52px icon-collapsed desktop states;
- cookie-backed desktop preference with deterministic server initialization and independent mobile state;
- Base UI Sheet-backed mobile navigation with the same permission-filtered groups;
- explicit Workspace, Sales, Operations, Catalogue, and Administration information architecture using only supported routes;
- nested active-route matching, safe unknown-route label, compact sticky workspace bar, customer-site link, trusted account context, and sign-out;
- flexible `min-width: 0` content canvas, header-aware inbox height, shared full-width loading geometry, and safe admin error boundary;
- pure navigation tests covering filtering, empty groups, labels, nested routes, unknown paths, and account actions.

Static verification passed TypeScript, ESLint, 63 unit/policy/navigation tests, migration verification, schema drift, production build, and whitespace checks. PostgreSQL integration and authenticated-route suites were not rerun because `TEST_DATABASE_URL` was absent and their runners correctly refused production fallback. Authenticated browser interaction was unavailable, so the keyboard, focus restoration, tooltip, dropdown, 320/768/1024/1440 reflow, zoom, and overflow criteria remain pending manual acceptance. No schema, API, domain, authentication, or permission-policy change was introduced.

Global layout enforcement completed:

- AdminShell is the sole owner of sidebar, responsive navigation, 48px global header, account controls, main viewport, and accessible breadcrumbs;
- the new shared AdminPage owns standard padding, content width, page title/description/actions, vertical rhythm, and standard/detail/full-height variants;
- Overview, Leads, Follow-ups, Inbox, Trips, Travel parties, Visa list/detail, Packages, and Agents now enter through AdminPage rather than recreating outer `<main>`, page background, padding, and page heading;
- duplicate page-level breadcrumbs, module eyebrows, and repeated introductory headings were removed;
- Packages now has exactly one global breadcrumb and one `Packages` page title;
- top-level panels and controls were normalized where safe without changing workflow internals.

Manual visual consistency is still not accepted. Localhost and auth configuration were verified; the unavailable browser-access host is the screenshot/interaction blocker. Review every admin route at 320, 375, 768, 1024, and 1440 CSS px before marking UI-02B complete.

## UI-03 — Operational dashboard

**Priority:** P1. **Dependencies:** UI-02; assignment/SLA backend only for personal queues.

- Reframe dashboard around permission-filtered attention queues using existing follow-up, handoff, visa readiness, proposal acceptance, and conversation facts.
- Reduce decorative cards and move secondary metrics below action queues.
- Add per-module loading/error/empty treatment.
- Label current global data accurately; do not call it “My work.”

Acceptance:

- A staff member can identify the highest-priority supported action within 10 seconds in usability testing.
- Every row links to actionable context without requiring a second search.
- Finance-restricted users receive no financial values in markup or responses.
- Partial module failure does not remove successful modules.
- No unsupported revenue/payment/SLA metrics appear.

## UI-04 — Lead and sales workspaces

**Priority:** P0/P1. **Dependencies:** UI-02; existing lead/follow-up commands; future assignment/SLA and enquiry/opportunity models clearly deferred.

### UI-04A: lead list/detail

- URL-backed filters and selected lead.
- Detail header with authoritative stage, contact/destination, next follow-up, and next valid command.
- Related conversation, sales tasks, temporary trip, party/visa links, and activity where current APIs permit.
- Permission-gated finance and AI context.

### UI-04B: explicit commands

- Replace icon-only transitions and prompts with command dialogs.
- Explain automatic task cancellation/generation and require reason/outcome/evidence.
- Standard stale-version conflict state.

### UI-04C: follow-up queue

- Overdue/Today/Upcoming/Completed views, grouped rows, contextual detail sheet, and explicit lifecycle dialogs.

Acceptance:

- Lead lifecycle cannot be changed through an ordinary edit form.
- Loss/reopen/complete/cancel/reschedule capture required server-validated fields.
- User sees automatic downstream task effects before confirming and sees resulting state afterward.
- URL preserves filter/selection through reload and back/forward.
- AI output is labelled non-authoritative and cannot silently change stage.
- “My tasks,” SLA, and owner routing remain absent until backend support exists.

## UI-05 — Communication inbox

**Priority:** P0. **Dependencies:** UI-02; existing conversation commands/provider statuses; durable outbox/template governance remain backend dependencies.

- Responsive three-pane desktop and staged mobile navigation.
- URL-backed view/search/selection.
- Message timestamps, direction/sender, provider status/failure, handoff and assignment prominence.
- Composer state for policy/template limitations; editable AI draft with provenance.
- Keyboard triage after accessible focus model is complete.

Acceptance:

- At 320 px only one operational pane is shown and back navigation preserves list/thread context.
- Sending, queued, delivered, read, and failed are visually and textually distinct.
- Duplicate clicks do not create duplicate UI attempts; server remains authoritative.
- AI never auto-sends and handoff/disabled automation is visible before compose.
- Internal notes cannot be confused with customer messages.
- Provider/durable-delivery limitations are accurately communicated.

## UI-06 — Trip and proposal workspaces

**Priority:** P1. **Dependencies:** UI-02/UI-04; existing temporary trip commands. Full quote/booking/supplier/finance UI blocked by backend roadmap.

- Queue qualified/proposed/accepted/booked records.
- Detail current proposal revision, estimate, due date, acceptance evidence, generated tasks, and activity.
- Focused create/revise sheet and explicit accept/book confirmation.
- Preserve precise disclaimers around supplier, payment, and availability facts.

Acceptance:

- Exact current revision/version is shown and submitted.
- Stale acceptance/revision/booking receives recoverable conflict UI.
- Booking confirmation lists actual generated operational tasks.
- No supplier confirmation, reservation, invoice, payment, or availability is depicted as implemented.

## UI-07 — Visa and traveler workspaces

**Priority:** P1. **Dependencies:** UI-02; current lifecycle/readiness/document metadata. Upload/preview blocked by private storage backend.

### UI-07A: visa queue/detail

- Queue by operational stage/blocker.
- Separate authoritative lifecycle, derived readiness, and customer publication state.
- Checklist groups, evidence/reason command dialogs, and audit timeline.

### UI-07B: travel parties

- Rename current scope to Travel parties.
- URL-backed list/detail with Members, Documents, Visa cases, Preferences, Emergency contact, and Activity.
- Lifecycle commands replace direct status select.

Acceptance:

- Empty checklist is clearly 0% and not ready.
- Optional/not-required items do not inflate readiness.
- Submission/decision requires evidence/reference UI matching server validation.
- Protected passport fields remain absent without permission.
- UI never suggests that document metadata is a secure uploaded file.
- Cross-parent record access remains not-found/denied.

## UI-08 — Customer 360

**Priority:** P1/P2. **Dependencies:** stable customer Phase 2A foundation exists; relationship reconciliation, scoped authorization, and complete customer APIs/UI projections are still required.

- Introduce Customers route only after an authorized customer list/detail contract exists.
- Identity/contact evidence, linked auth identities, enquiries/leads, travel parties, trips, visas, conversations, tasks, and activity.
- Shared-contact ambiguity and manual link/revoke workflows must show provenance and require explicit review.

Acceptance:

- Stable customer ID, not mutable email, is the workspace key.
- Shared contact points never silently merge customers.
- Identity link/revocation is explicit, audited, permission-gated, and idempotent.
- Unsupported lifetime value, consent, bookings, and merge/unmerge are not shown.
- Cross-customer and cross-scope negative tests pass before route release.

## UI-09 — Remaining administration and settings

**Priority:** P1. **Dependencies:** UI-02; current agents and messaging policy. Organization/team/settings additions depend on backend roadmap.

### Agents

- Dense staff table, search/status filters, grouped capabilities, workload facts, activity, and explicit suspend/reactivate/update-permission dialogs.
- Show reassignment impact supported by existing commands.

### Packages

- Dense catalogue list, structured editor sections, tokenized features, public preview, and lifecycle command dialogs.

### Settings

- Move current global WhatsApp automation policy from Leads into admin Settings.
- Add version conflict/reload and reason capture.
- Do not add organization, templates, integrations, AI governance, or consent controls before APIs exist.

Acceptance:

- Raw permission identifiers are accompanied by understandable capability groups.
- Suspending staff communicates supported assignment effects and does not claim session revocation.
- Package lifecycle is separate from ordinary edits; no deletion control exists.
- Public visibility updates immediately after successful package command.
- Settings mutations require current version/reason and render conflicts safely.

## UI-10 — Customer portal and public website

**Priority:** P1/P2. **Dependencies:** UI-02 foundations adapted to customer shell; stable ownership rollout; document upload and notifications remain backend dependencies.

### Portal

- Portal navigation and overview centred on required actions.
- Consolidate duplicate `/trips` experience after redirect/link compatibility review.
- Customer-friendly status labels and proposal acceptance summary.
- Explicit metadata-only document state until upload exists.

### Public/auth/enquiry

- Align controls/typography/focus while preserving public brand character.
- Reduce excessive motion and support reduced-motion mode.
- URL-backed package/destination filters and prefilled enquiry context.
- Remove or label unsupported newsletter/email capture and unsupported marketing metrics.

Acceptance:

- Portal resources are proven owner-scoped through route/browser security tests.
- Customer can identify required action and current proposal/visa/document facts without internal CRM terminology.
- Proposal acceptance states exact revision and estimate.
- No fake upload, payment, live availability, or notification functionality.
- Public pages meet contrast, reflow, keyboard, and reduced-motion criteria.

## UI-11 — Responsive, accessibility, and browser verification

**Priority:** P0 release gate, continuous. **Dependencies:** each preceding slice; browser test tooling and test auth fixture.

- Establish Playwright or equivalent only when local/test Supabase authentication is safely available.
- Automated axe checks plus manual keyboard, screen-reader smoke, zoom/reflow, reduced motion, and browser matrix.
- Test loading, empty, error, permission-denied, validation, stale conflict, and provider-failure paths.

Acceptance:

- WCAG 2.2 AA automated checks have no serious/critical violations on audited routes.
- All supported workflows complete by keyboard with visible focus and correct focus return.
- 320 px reflow, 200% zoom, and desktop widths have no unintended page overflow.
- Latest stable Chrome, Firefox, Safari/WebKit, and Edge smoke paths pass.
- Permission-hidden actions remain absent and direct unauthorized navigation remains denied.
- Production build, type check, lint, unit, integration, route-security, and browser suites pass.

## Recommended sequence

1. UI-02A shared tokens/state/command primitives. **Implemented; manual visual sign-off pending.**
2. UI-02B responsive shell, route loading/error frames. **Implemented; manual interaction sign-off pending.**
3. UI-04A lead list/detail as the next independently implementable business proof.
4. UI-05 inbox responsiveness and message-state clarity.
5. UI-03 action-oriented dashboard using the improved destinations.
6. UI-07 visa/travel-party workspaces.
7. UI-06 temporary trip/proposal workspace.
8. UI-09 agents/packages/settings.
9. UI-08 only after customer contracts and authorization projections are complete.
10. UI-10 portal/public consolidation.
11. UI-11 is enforced during every slice and completed as a release-wide pass.

## First independently implementable task

## Exact next independently implementable task

**UI-04A — lead list/detail workspace.** Stop after the URL-backed list/detail foundation; lifecycle-dialog migration remains UI-04B and follow-up queue redesign remains UI-04C.

Scope:

- preserve existing lead CRUD, lifecycle commands, permissions, AI/WhatsApp behavior, expected versions, and API contracts;
- move search, filters, and selected lead into stable URL state with reload/back/forward continuity;
- present a compact lead list beside a selected-record detail workspace using only currently authoritative fields;
- show stage, contact/destination, next supported follow-up, permission-gated estimate data, and the next valid existing command;
- link existing conversation, follow-up, temporary trip, travel-party/visa, and activity context only where current authorized contracts expose it;
- provide loading, no-records, no-results, error, permission-limited, and stale-selection states using UI-02A components;
- verify responsive staged list/detail behavior without changing the newly established application shell.

Out of scope: lifecycle command-dialog redesign (UI-04B), follow-up queue redesign (UI-04C), assignment/SLA, Customer 360, global search, schema/API/domain changes, or unsupported related-record projections.
