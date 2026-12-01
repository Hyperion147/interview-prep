# TravelDesk product design system

> Proposed shared system for the existing Tailwind, shadcn/Base UI, Lucide, and Sonner stack. This document defines the target; it does not mean every primitive has been implemented.

## 1. Principles

1. **Work before decoration.** The primary state, blocker, and next action should be visible before analytics or supporting prose.
2. **Facts have provenance.** Separate authoritative state, derived readiness, estimates, AI suggestions, and future/unavailable information.
3. **Compact, not cramped.** Prefer 32–40 px controls and 40–48 px rows, while preserving readable line-height and touch targets where needed.
4. **Commands explain consequences.** Ordinary edits use forms; lifecycle changes use command dialogs with required evidence/reason and conflict recovery.
5. **Colour reinforces meaning.** Never use colour as the only indicator and never assign one colour to unrelated meanings.
6. **Progressive disclosure.** Lists support scanning; details support decisions; sheets/dialogs support focused action.
7. **Permission clarity.** Hide inaccessible commands, but explain inaccessible sections when their absence would otherwise be confusing.

## 2. Foundations

### Typography

Use one product sans stack for CRM and portal: `ui-sans-serif, system-ui, sans-serif`. The public site may retain Raleway for display headings, but controls and body content should use the product sans stack. Use Geist Mono only for IDs/provider references where monospacing helps.

| Token | Size / line height | Weight | Use |
|---|---:|---:|---|
| `display` | 40/44 desktop, 32/36 mobile | 650 | Public hero only |
| `page-title` | 24/32 | 650 | Workspace/page title |
| `section-title` | 16/24 | 600 | Main section heading |
| `record-title` | 18/26 | 650 | Selected record header |
| `body` | 14/21 | 400 | Default product copy |
| `body-strong` | 14/21 | 600 | Names and primary values |
| `small` | 12/18 | 400/500 | Metadata and help |
| `label` | 12/16 | 600 | Form and table labels |
| `code` | 12/18 | 500 mono | IDs/references only |

Avoid all-caps eyebrows as a default. Use them only for very small categorical metadata, with sufficient contrast and modest tracking.

### Spacing

Base unit: 4 px. Allowed sequence: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.

- Control internal gap: 6–8 px.
- Dense row padding: 8 px vertical / 12 px horizontal.
- Standard row padding: 12 / 16 px.
- Card/panel padding: 16 px; 20–24 px only for page-level empty states.
- Section gap: 24 px.
- Page side padding: 16 px mobile, 24 px tablet, 28–32 px desktop.
- Avoid nested cards with independent 24 px padding.

### Surfaces

| Level | Purpose | Treatment |
|---|---|---|
| Canvas | app background | neutral 50 |
| Surface | navigation/panel/table | white, 1 px neutral border |
| Raised | dialog/sheet/popover | white, border, restrained shadow |
| Subtle | selected row, grouped metadata | neutral or accent 50 |
| Inverse | rare high-emphasis header | neutral 950 with white text |

Use shadows only for overlays or clear elevation. Standard panels and tables use borders, not `shadow-sm` by default.

### Borders and radii

- Divider/border: neutral 200 at 1 px.
- Focus ring: 2–3 px visible accent ring with offset/contrast.
- Inputs/buttons: 6–8 px radius.
- Panels: 10–12 px radius.
- Dialog/sheet: 12–16 px radius.
- Pills only for status, filters, or compact tags—not every control.

### Colour

Keep product surfaces neutral. Use indigo as the CRM action/selection accent and teal as a restrained public-brand accent; do not mix them inside one workspace.

| Meaning | Token family | Examples |
|---|---|---|
| Primary action/selection | indigo | selected record, main button, focus |
| Informational | blue | new/unread information |
| Waiting/attention | amber | due, awaiting review, missing input |
| Positive/complete | emerald | completed, approved, delivered |
| Critical/destructive | rose | failed, rejected, overdue, destructive command |
| Neutral/inactive | slate | draft, inactive, cancelled, metadata |
| AI assistance | violet | AI-generated, never authoritative state |

Status text must accompany colour/icon. Ensure WCAG AA contrast. Do not use green for uploaded/under-review merely because it is “good”; use waiting/neutral until authoritative approval.

## 3. Core components

### Application shell

- Desktop sidebar: 224 px expanded; current location, grouped permission-aware links, account menu at bottom.
- Mobile/tablet: top bar plus accessible navigation sheet; no horizontal nav strip.
- Main canvas owns max width only where needed; list/detail and inbox workspaces may use full available width.
- Header supports optional breadcrumb, record context, primary command, and overflow menu.

### Workspace header

Required API concept:

- title and one-line description;
- optional breadcrumb/back target;
- authoritative status or scope label;
- one primary action, optional secondary action, overflow actions;
- no decorative eyebrow by default.

At narrow widths, actions collapse into an overflow menu while title/status remain visible.

### Status badge

Map domain states centrally to label, tone, and optional icon. Badges must not accept arbitrary colour classes from feature files. Distinguish:

- lifecycle state;
- derived readiness/progress;
- urgency/SLA;
- provider delivery state;
- publication/visibility;
- AI suggestion.

Never convert internal values with `replaceAll` as the only customer-facing copy; use explicit label maps.

### Tables and dense lists

- 40 px header, 44–48 px row minimum.
- Primary identity left; state and next action near it; metadata follows; actions right.
- Use tabular numerals for money/counts/dates.
- Sticky header for long tables; sticky identity/action columns only where they materially help.
- Row click selects/opens; interactive controls inside remain independently focusable.
- Selected, focused, hover, unread, and disabled states are distinct.
- Mobile priority: transform to a structured row/card, not a squeezed table.
- Always provide loading rows, no-records state, no-results state with filter reset, error with retry, and result count.
- Sorting/pagination only when backend supports them; do not fake client pagination over incomplete data.

### Forms

- Label above control; optional/required indicator; help below; error next to field.
- Submit errors map to fields when API validation provides paths; retain values after failure.
- Use `SelectField`, not native selects, unless native behaviour is intentionally required.
- Date/time controls state timezone.
- Use sections for forms longer than seven fields.
- Use tokenized list input for features instead of comma-separated text.
- Disable submit while pending and announce result. Keep cancel visible.
- Ordinary edit sheets do not expose lifecycle fields.

### Command dialogs

For qualify, close lost, complete, cancel, reschedule, publish, suspend, reject, submit, decide, book, and similar commands:

- command-specific title and current → target state;
- consequence and automatic downstream actions;
- structured reason/outcome/evidence fields;
- affected related records when known;
- expected-version conflict response with Reload and Review changes;
- destructive tone only for genuinely destructive/risk-bearing commands;
- focus trap, Escape/cancel, return focus, and screen-reader description.

Never use `window.prompt` or `window.confirm` for business commands.

### Detail panel / record workspace

Header: identity, authoritative state, key metadata, primary next action. Body: grouped facts and related-record sections. Rail: tasks, AI/context, activity, or assignment—not all at once without priority.

The URL should encode record selection. On mobile, detail becomes a route-like view with a Back to list action.

### Side sheet

Use for ordinary record creation/editing, secondary detail, filters on small screens, and long but non-navigational context. Do not use for a multi-step workflow that must survive navigation unless draft persistence exists.

### Activity timeline

One component for audit/domain activity:

- actor/system, command label, timestamp, reason/outcome, state change summary;
- related-record links where authorized;
- newest first by default with a “Show more” control;
- no secret, passport, message body, or unsupported metadata leakage.

### Task list

Rows show due state, title, linked record, category, channel, and available next command. Overdue is derived and visually explicit. Ownership must not appear until backend supports it.

### Empty states

Variants:

- **First use:** what belongs here + permitted create action.
- **No results:** active-filter summary + Clear filters.
- **All caught up:** positive, restrained confirmation.
- **Prerequisite missing:** what must happen elsewhere, with link if permitted.
- **Permission denied:** concise explanation and safe navigation; do not imply the record is absent.

Avoid illustrations in operational empty states.

### Loading and errors

- Skeletons match final geometry and preserve panel widths.
- Keep stale list/detail data visible during refresh when safe, with a subtle pending indicator.
- Route errors use a consistent panel with Retry, safe navigation, and a request/reference ID when available.
- Partial dashboard module failure should not erase successful modules.
- Toasts confirm transient mutations; persistent or blocking failures remain inline.

### Feedback

- Sonner: brief success, queued operation, non-blocking failure.
- Inline alert: validation, permission, provider configuration, or persistent failure.
- Banner: workspace-wide degraded state or policy conflict.
- Progress should describe actual server/provider state; never imply completion from an optimistic client state.

### Action menus

- Primary next action visible.
- Less frequent valid commands in an overflow menu.
- Inaccessible actions omitted; disabled only when explaining a temporary business precondition is valuable.
- Menu labels are verbs with objects (“Close lead as lost”), not ambiguous labels (“Change”).

## 4. Responsive patterns

- Breakpoints are based on content, not device names.
- Under approximately 768 px: sidebar becomes sheet; tables become priority rows; dialogs become near-full-screen sheets; list/detail shows one panel at a time.
- Inbox: conversation list → thread → details, with visible back navigation and preserved scroll/draft.
- Under approximately 1024 px: contextual rail moves behind a Details button or below main content.
- Touch targets should be at least 44 px where the interface is likely used by touch; compact desktop icon targets require tooltip and accessible name.

## 5. Accessibility requirements

- WCAG 2.2 AA target for staff, portal, auth, and public routes.
- Complete keyboard path through navigation, filters, lists, dialogs, menus, and commands.
- Visible focus not obscured by sticky elements.
- Correct landmarks, heading order, table headers, dialog names/descriptions, and live regions.
- Colour-independent statuses and chart equivalents.
- Respect `prefers-reduced-motion`; public GSAP effects must have a non-animated presentation.
- Announce loading completion, validation summaries, save success, and conflicts without moving focus unexpectedly.
- Preserve zoom to 200% and reflow at 320 CSS px without horizontal page scrolling; data tables may use contained scrolling where unavoidable.

## 6. Content and data language

- Use “estimate” for lead/package/proposal money until finance exists.
- Use “document readiness” for checklist percentage, never “visa progress” without qualification.
- Use “booking confirmed in TravelDesk” only with the existing command caveat; do not imply supplier confirmation or payment.
- Label AI output “AI suggestion” with generated time/model where helpful.
- Use explicit customer-friendly labels rather than exposing enum values.
- Explain automated effects in command dialogs and success feedback.

## 7. Implementation governance

- Extend existing primitives before adding dependencies.
- Centralize tokens and state maps; feature components must not define independent colour systems.
- New shared components require accessibility tests or documented manual keyboard checks.
- Each migrated page must include loading, empty, error, no-results, conflict, permission, and responsive acceptance states applicable to that page.
- Visual changes must not alter permission checks, payloads, domain commands, optimistic versions, or audit behaviour.

## 8. UI-02A implementation record

Implemented on 1 December 2026 as the bounded shared-foundation and Packages proof slice.

### shadcn configuration and installed primitives

The project remains on shadcn `base-nova`, RSC, Tailwind CSS v4 CSS variables, neutral base, Lucide icons, and Base UI. No Radix or parallel component system was introduced. The registry added the following unmodified compatible primitives because they were absent and required by shared compositions:

- `Dialog` for structured lifecycle commands;
- `Sheet` for focused record editing;
- `DropdownMenu` and `Breadcrumb` for workspace-header composition;
- `Alert` for persistent errors and conflicts;
- `Separator`, `ScrollArea`, and `Tooltip` for shared layout/accessibility support.

The registry skipped the existing customized Button. No package or lockfile dependency changed because all generated primitives use the already-installed `@base-ui/react` package.

### Theme and variants

`globals.css` retains the standard shadcn variables and adds paired background/foreground tokens for success, warning, information, critical, inactive, AI assistance, and selected records. The CRM keeps an indigo primary/accent scope under `.crm-workspace`; the public `.travel-home` teal identity is unchanged. Dark token counterparts and CRM reduced-motion rules are present.

Badge variants are `neutral`, `information`, `success`, `warning`, `critical`, `inactive`, and `ai`, in addition to existing shadcn variants. Button pending presentation uses `aria-busy`; table rows have visible focus-within and selected-record treatments. Feature code should use `StatusBadge` rather than selecting a semantic Badge tone directly for domain lifecycle state.

### Shared CRM components

All shared compositions live in `src/components/shared` and contain no API calls, permission decisions, or domain transition rules.

| Component | API and composition |
|---|---|
| `WorkspaceHeader` | title, description, breadcrumbs, status, primary/secondary actions, overflow action descriptors; composes Breadcrumb, Button, and DropdownMenu |
| `StatusBadge` | typed domain plus raw state; explicit label/tone registry; unknown values become readable neutral states, never success |
| `EmptyState` | no-records, no-results, all-caught-up, missing-prerequisite, and permission-limited variants; caller owns authorized action rendering |
| `ErrorState` | safe title/description, retry, reference ID, and permission-limited presentation; never renders exception objects |
| `LoadingRows` | table, list, record-header, and detail skeleton geometry with an accessible loading label |
| `CommandDialog` | controlled open state, state transition summary, consequences, optional required structured text input, pending state, inline errors, non-retrying stale conflict, and explicit cancel |
| `SideSheet` | title/description, scrollable content and optional footer composed directly from shadcn Sheet/ScrollArea |
| `ActivityTimeline` | authorized actor/action/time/state/reason/related-link presentation; no fetching or fabricated events |

Example domain status:

```tsx
<StatusBadge domain="publication" value={packageRow.status} />
```

Example command rule ownership remains in the feature:

```tsx
<CommandDialog
  open={open}
  onOpenChange={setOpen}
  title="Retire package"
  description="Remove this package from public results?"
  input={{ label: "Reason", required: true, minimumLength: 2 }}
  onConfirm={(reason) => runPackageCommand({ command: "retire", reason })}
/>
```

### Packages proof

The Packages administration page now demonstrates the shared header, compact summary/filter geometry, semantic publication badges, standardized loading/error/no-records/no-results states, restrained bordered cards, catalogue-estimate language, a Sheet-based existing editor, and structured retire/restore commands. The request remains `POST /api/packages/:id/commands` with the same command, expected version, required reason, authorization and audit effects. Publish/unpublish remain existing direct commands; the complete catalogue/editor redesign is intentionally deferred.

### Accessibility and responsive behavior

Generated Base UI Dialog and Sheet provide focus management, Escape dismissal, modal semantics, and focus restoration. New controls have accessible names; command validation/conflict and form errors use alert semantics; status always has text; loading has `role=status`; CRM animation is reduced under `prefers-reduced-motion`. Package actions wrap and filters move from one column at 320 px to two at 768 px and a compact five-control row at wide desktop widths. The Sheet uses full width on narrow screens and a bounded width on desktop.

Automated DOM accessibility or keyboard assertions were not added because the repository has no component/browser test environment. Browser screenshots and manual 320/768/1024/1440 visual checks could not be captured because the available browser-access host rejected the local tab. Compilation is not treated as visual verification; manual review remains required before broader migration.

### Verification results

- migration artifacts: 10 verified;
- schema drift: none;
- TypeScript: passed;
- ESLint: passed;
- unit/policy/UI-foundation tests: 58/58 passed;
- PostgreSQL integration tests: 24/24 passed;
- authenticated route tests: 16/16 passed;
- production build: passed, 37 pages generated;
- whitespace check: passed.

## 9. UI-02B application shell record

Implemented on 1 December 2026 as the responsive administrative-shell slice. This record does not mark browser or keyboard acceptance complete.

### Sidebar architecture

The shell uses the compatible shadcn `base-nova` Sidebar registry implementation and its existing Base UI Sheet, Tooltip, Button, Separator, and Skeleton dependencies. The registry added `src/components/ui/sidebar.tsx` and `src/hooks/use-mobile.ts`; it did not overwrite customized UI-02A primitives or add a package. The generated mobile hook was adapted to `useSyncExternalStore` so server rendering has a deterministic non-mobile snapshot and the project’s React lint policy is satisfied. `SidebarInset` renders a neutral `div` instead of another `main` landmark because existing route workspaces already own their primary `main` element.

Desktop width is `14rem` expanded and `3.25rem` icon-collapsed. The SidebarProvider stores only the presentation preference in the `sidebar_state` SameSite cookie for seven days. The server layout reads that preference to avoid an expanded-to-collapsed layout jump. Mobile Sheet state remains independent and is never persisted. `Ctrl/Cmd+B`, the header trigger, and the rail toggle the desktop state.

### Navigation configuration and permissions

`src/lib/crm/admin-navigation.ts` is the explicit route-label and grouping source:

- Workspace: Overview, Inbox;
- Sales: Leads, Follow-ups;
- Operations: Trips, Travel parties (`/admin/clients`), Visas;
- Catalogue: Packages;
- Administration: Agents.

The client receives only the role and permissions from the already-authenticated server layout. Filtering reuses `hasAnyStaffPermission`, including existing legacy grants; it does not grant access or replace route/API authorization. Empty groups are removed. Exact and nested matching activates the longest supported parent route, while unknown admin paths receive the safe `Workspace` header label. Pure tests cover permission filtering, empty groups, labels, nested matching, unknown routes, and supported account actions.

### Responsive shell and account controls

At 768 CSS px and above, the fixed sidebar supports expanded and icon-only states. Icon-only destinations retain accessible link names and display tooltips. Below 768 px, the same permission-filtered content renders in the Base UI Sheet with focus trapping, Escape dismissal, focus restoration, scroll locking, and close-on-navigation behavior supplied by the existing primitives. Desktop and mobile navigation are not rendered visibly at the same breakpoint.

The 48px sticky workspace bar contains the sidebar trigger, an explicit current-module label, and the account menu. Trusted Supabase claim email is used as the account label when present; otherwise a role label is shown. The menu exposes only the supported customer-website link and local-session sign-out action. It does not expose staff IDs or invent profile/settings flows.

### Content canvas, loading, and errors

The shell canvas uses `min-width: 0`, clips page-level horizontal overflow, preserves route-owned contained scrolling, and does not impose a global maximum width or nested card. Existing pages continue to own their page padding and internal layouts. Direct `main` children receive a viewport-height floor accounting for the 48px bar. The inbox height likewise accounts for that bar so its existing operational scrolling remains contained.

The shared admin loading frame remains inside the persistent shell and now uses full available width rather than the former dashboard maximum. Feature-specific loaders remain unchanged. `src/app/admin/error.tsx` uses the shared `ErrorState`, exposes retry and overview recovery, optionally displays only Next.js’s safe digest, and never renders exception messages or data.

### Verification boundary

Static verification covers TypeScript, ESLint, navigation unit tests, migration integrity, schema drift, and production compilation. The current environment did not provide `TEST_DATABASE_URL`, so PostgreSQL integration and authenticated-route suites could not be rerun without violating their production-database safety boundary. No authenticated browser session was available; therefore 320/768/1024/1440 reflow, Sheet focus behavior, collapsed tooltip interaction, account-menu interaction, zoom, and keyboard traversal remain manual acceptance items. UI-02B must remain pending manual acceptance until those checks are observed.

## 10. UI-02A.1 visual correction record

Implemented on 1 December 2026 after the original Packages proof failed manual visual acceptance. Status: **implementation correction completed; manual visual acceptance pending**.

### Adoption discrepancies found

- shared tokens existed, but `SelectField` forced a white surface instead of consuming `background`;
- Packages stacked separate rounded summary, filter, count, and card surfaces, creating weak hierarchy and excessive containers;
- record cards omitted their authoritative cover imagery and crowded every lifecycle command into the card footer;
- filter Select triggers had no explicit accessible names, controls mixed 36px and 40px heights, and the result count was visually detached from its filters;
- the editor presented all fields as one flat grid, mixed control geometry, and kept its action footer inside ordinary scrolling content;
- legacy Dashboard, Leads, Follow-ups, Inbox, Travel parties, Visas, and Agents still contain feature-local slate/indigo/status colours and page containers. Those are documented migration debt, not safe candidates for a global search-and-replace.

### Corrections

`SelectField` now consumes `bg-background`, allowing public, CRM, light, and future dark scopes to remain authoritative. The public `.travel-home` teal identity and the scoped `.crm-workspace` accent remain unchanged.

Packages now uses one restrained filter/results surface, explicit filter names, consistent 36px controls, integrated result counts, compact category totals, and a responsive one/two/three-column card grid. Cards use the existing package image URL with a fixed 16:9 ratio, semantic publication badge, 18/26 record title, 14/21 body copy, 12/18 metadata, neutral border/card tokens, and one accessible action menu. Retire/restore continue to use the existing structured command dialog, expected version, reason, audit effect, and payload.

The editor retains the same draft and request contract but groups fields into Package details, Destination, Stay and catalogue estimate, and Media and inclusions. Labels use the 12/16 scale; section titles use 16/24; inputs/selects use a consistent height; text areas remain resizable; the desktop Sheet is widened to `max-w-2xl`; narrow screens retain full-width Sheet behavior; and the action row is sticky above the Sheet viewport edge. API validation errors remain in the form without clearing entered values.

### Verification boundary and manual checklist

The browser-access host remained unavailable, so no screenshots were captured and responsive behavior is not claimed as visually accepted. Review `/admin/packages` with authenticated synthetic/development data at 320, 375, 768, 1024, and 1440 CSS px. Verify header wrapping, filter stacking, count updates, one/two/three-column cards, 16:9 images, long titles/descriptions, action-menu reachability, create/edit Sheet scrolling, sticky actions, validation value preservation, command-dialog positioning, keyboard dismissal/focus return, and absence of page-level horizontal overflow.

Remaining legacy feature styling must be corrected within UI-03/UI-04/UI-05/UI-07/UI-09 rather than by changing shared semantics underneath unreviewed workflows.

## 11. UI-02B global administrative layout enforcement

Implemented on 1 December 2026. Global visual consistency remains pending manual viewport acceptance.

### Ownership model

1. `src/app/admin/layout.tsx` and `src/components/admin-sidebar.tsx` form **AdminShell**. They own authentication, permission-filtered navigation, the 48px global header, the only breadcrumb trail, account controls, responsive navigation, and the main viewport.
2. `src/components/shared/admin-page.tsx` is **AdminPage**. It owns page title/description/actions, a compact 8px horizontal gutter across standard and full-height layouts, full-width viewport usage, 24px header/content and section rhythm, and explicit `standard`, `detail`, and `workspace` variants. Feature panels retain their own 16px internal padding for readability.
3. Feature components own filters, tables, lists, record panels, forms, domain actions, and business state. They must not render another page breadcrumb, outer page title, viewport background, or independent page padding.

`WorkspaceHeader` remains the shared page-heading composition inside AdminPage. It no longer owns breadcrumbs, outer borders, backgrounds, or padding. Its title is 24/32 semibold and description is 14/21. The shell breadcrumb uses the shadcn Breadcrumb primitive with sibling list items and safe explicit route labels.

### Page variants and migrated routes

| Variant | Routes | Central behavior |
|---|---|---|
| Standard | Overview, Leads, Follow-ups, Trips, Visa list, Packages, Agents | common content width, padding, title/action alignment, 24px vertical rhythm |
| Record detail | Visa detail | standard boundary and typography with record-specific back action/status/content |
| Full-height workspace | Inbox, Travel parties | `calc(100dvh - 48px)`, `min-width: 0`, contained feature scrolling; Inbox uses an accessible hidden page title |

Packages now has only the shell breadcrumb, one title (`Packages`), one description/action row, its existing filters/count/records, and unchanged editor/commands. The redundant `Admin / Packages` and `Catalogue records` headings were removed.

Top-level legacy surfaces in Overview, Leads, Follow-ups, Visa list, Packages, and Agents now use consistent `bg-card`, `border-border`, approximately 8–10px radius, 16px panel padding, and restrained/no shadows where changed. Deeper workflow-specific colours and dense internal compositions remain explicitly deferred to their dedicated milestones; lifecycle, urgency, readiness, and AI distinctions were not flattened.

### Verification infrastructure finding

Localhost is reachable and `/admin/packages` correctly returns the staff-login redirect. Supabase configuration is present. The blocker is the browser-access host/tooling itself, which reports unavailable before opening a tab; it is not the development server, localhost, or missing authentication configuration. No authentication bypass or production data was used. Screenshots and rendered 320/375/768/1024/1440 verification therefore remain pending.
