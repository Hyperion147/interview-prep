# TravelDesk UI/UX architecture and operational usability audit

> Audit date: 1 December 2026. Scope: every current public, authentication, staff, and customer route in `src/app`, shared frontend components, permission policy, domain-command documentation, and the current backend roadmap. This is an audit and target architecture only; it does not claim that proposed functionality exists.

## 1. Executive assessment

TravelDesk has useful end-to-end workflows, but the interface presents them as separate feature pages rather than one operational system. The strongest current pattern is the inbox and traveler list/detail layout: staff can keep a record selected while reading context and acting. The weakest pattern is a collection of large page headers, repeated summary cards, modal forms, browser prompts, and row-level icon actions that make lifecycle decisions hard to understand and easy to execute without adequate context.

The redesign should not start with new colours or charts. It should first establish:

1. one compact, permission-aware application shell;
2. one workspace header and state vocabulary;
3. reusable list/detail, task, timeline, command, and feedback patterns;
4. a clear path from a work queue to a record, its context, and its next valid command;
5. an explicit distinction between implemented facts, derived indicators, AI suggestions, and future capabilities.

The recommended visual direction is a restrained operational product influenced by Linear's density and keyboard model, Attio's record views, and Front's list/conversation/context layout. These are conceptual references, not cloning targets.

## 2. Evidence and constraints

### Existing frontend foundation

- Next.js 16 Server and Client Components, Tailwind CSS 4, shadcn/Base UI primitives, Lucide, and Sonner are sufficient. No new UI dependency is required for the first slices.
- Existing primitives cover buttons, cards, inputs, textareas, selects, tables, badges, skeletons, and toasts, but there is no shared dialog, sheet, command menu, tabs, breadcrumb, empty state, alert, field-error, pagination, or workspace-header component.
- Global tokens are mostly monochrome shadcn defaults. The public site overrides teal while the CRM overrides indigo; many pages bypass tokens with direct `slate`, `blue`, `indigo`, `amber`, `emerald`, and `rose` classes.
- Raleway is the public-site body font, the CRM resets to system UI, and headings alternate between `font-bold`, `font-semibold`, and component defaults. This creates visible product fragmentation.
- The root chatbot is globally mounted and hides itself by route logic. That works, but route-level composition would be easier to reason about.

### Existing backend capabilities represented in this audit

Implemented: role/permission checks; lead lifecycle commands; follow-up lifecycle commands; WhatsApp inbox, assignment, handoff, importance, internal notes, provider status and AI brief; traveler groups, members and document metadata; visa lifecycle/checklist/readiness/publication; versioned package publication lifecycle; proposal/revision/acceptance/booking commands; stable customer/contact/auth-identity foundation; audit records; customer portal; Google/email authentication.

Partial: stable customer ownership is available at service/schema level but no Customer 360 workspace exists; trips are a temporary single-row aggregate rather than quotes/bookings; AI is useful but lacks a full governed run/evaluation model; document records do not provide secure upload/download; agent suspension denies app access but does not revoke Supabase sessions; task ownership/SLA/recurrence are absent.

Missing and therefore not to be depicted as working: organizations/branches/teams and record-level scope; complete enquiry/opportunity separation; assignment rules and SLAs; supplier/contract/availability data; quote line items and approval; real reservations/bookings; invoices/payments/refunds; B2B partners; consent management; durable jobs/outbox; notifications; private document storage; complete Customer 360 metrics and merge UI.

## 3. Cross-product findings

### Information architecture and navigation

- The sidebar is permission-aware and correctly hides inaccessible modules, but at mobile widths it becomes a horizontal strip with no overflow affordance, grouped labels, account menu, or stable current-location context.
- `Travelers` is labelled as if it were customer management, while the backend now has stable customers. `Clients` exists in the URL but not the label. This ambiguity will worsen when Customer 360 is introduced.
- Follow-ups are separated from leads, inbox, trips, and visas without a shared task surface or contextual task panel. Staff repeatedly navigate away from the record they are handling.
- `/portal` and `/trips` duplicate customer trip presentation. `/portal` is the more complete destination; `/trips` should eventually redirect or become a focused nested portal route.
- No settings route exists even though a global WhatsApp automation setting exists. It is exposed inside Leads, where it looks record-specific.
- There is no global search, recent records, command palette, notification centre, or keyboard navigation.

### Hierarchy, density, and consistency

- Admin pages use inconsistent outer containers: full-width borders, `p-4`, `p-5`, `p-8`, or a `max-w-[96rem]` dashboard. Headers and section spacing change per module.
- Dashboard cards use soft shadows, rounded 2xl containers, colourful icon tiles, and multiple summary blocks. This is visually pleasant but consumes space before actionable work.
- Leads and visas use tables; packages and agents use cards; follow-ups use list cards. These choices are not consistently tied to record density or action needs.
- Status colours are defined independently in multiple files. The same colour can mean stage, urgency, success, or AI priority.
- Uppercase tracked eyebrow labels appear throughout and compete with actual page titles.
- Many forms are embedded in custom fixed overlays rather than one accessible dialog/sheet primitive. Focus trapping, return focus, escape handling, and background inertness are not consistently guaranteed.

### Workflow continuity

- Lifecycle commands are typically tiny icon buttons in a table row. The valid transition and its consequence are hidden in a tooltip/title rather than expressed as a primary next action.
- Commands requiring a reason use `window.prompt` in leads, follow-ups, packages, agents, and document flows. Prompts cannot show consequences, validation, structured fields, or conflict recovery.
- Optimistic-version conflicts are supported by APIs but usually surface as a toast or generic inline error. There is no standard “record changed” state with compare/reload/retry actions.
- Audit events exist for major commands but are visible only in parts of visa and inbox workflows. Leads, follow-ups, packages, trips, travelers, and agents lack a consistent activity timeline.
- Related-record links are sparse. Inbox links to a lead, but lead rows do not provide a persistent detail workspace showing conversation, tasks, traveler party, trip, visa, and audit context.
- Permission-aware hiding is generally present at route/page level, but empty layout regions and explanatory copy do not consistently distinguish “no records,” “filtered out,” and “not permitted.”

### Forms and feedback

- Forms have labels and server validation, but field-level error mapping is mostly absent; failures appear as one generic panel or toast.
- Required/optional semantics, help text, input formatting, and destructive consequences are inconsistent.
- Package creation is a long form with 15+ fields in one modal and comma-separated features. It needs sections and progressive disclosure.
- Date/time fields do not always show timezone context near the control.
- Sonner is used in richer workspaces, but some CRUD pages only set inline error strings. Success feedback is inconsistent.
- Buttons generally have good disabled states, but pending labels are not universal and icon-only actions sometimes lack visible labels.

### Loading, empty, error, and responsive states

- Skeletons exist for admin route loading, clients, inbox, and packages. `/trips` and `/enquire` still use raw loading text; visa checklist uses an anonymous pulsing block.
- Many client workspaces do not preserve selected record, filters, or scroll position in the URL. Reloading loses context and browser back/forward is less useful.
- Some empty states are useful, but most lack a recommended action, filter reset, or explanation of prerequisites.
- Error states vary from a retry card to a text banner or toast. There is no route `error.tsx` coverage for admin modules.
- The four-column inbox is desktop-only in practice. At smaller widths it will compress navigation, list, conversation, and AI context rather than use staged panels.
- Wide tables rely on horizontal scrolling, but sticky identity/action columns and responsive column priorities are absent.

### Accessibility

- Positive: semantic tables, many labels, focus rings from shared controls, `aria-current` in navigation, and named chatbot controls.
- Gaps: custom modal overlays lack a proven dialog semantic/focus lifecycle; many icon-only command buttons depend on `title`; status meaning often relies on colour; dense clickable list rows need clearer focus/selected states; charts/bars lack textual relationships; mobile navigation has no menu semantics; reduced-motion handling is incomplete on the animation-heavy public site.
- The dashboard pipeline bars are decorative divs without accessible value descriptions beyond adjacent numbers.
- Public pages use very large uppercase headings, background imagery, GSAP animation, blend modes, and low-opacity text that may reduce readability and motion comfort.

## 4. Route-by-route audit and target layout

### Public shell and `/`

**Audience and job:** prospective traveler; understand the offering, browse destinations/packages, enquire, or enter an existing account.

**Current:** polished image-led hero, large animated typography, destination carousel, CTA, fixed navigation, account-aware dashboard/portal link, chatbot. Visual quality is higher than the operational app but feels like a separate brand. Navigation is complex and animated. The hero prioritizes spectacle over fast trip discovery.

**Problems:** oversized headings and animation; teal public tokens versus indigo CRM tokens; newsletter-like CTA is not connected to a subscription backend; account state is available but the primary journeys are not clearly ordered; no concise trust/service explanation; mobile menu complexity; chatbot competes with page CTA.

**Target:** retain the marketing character but standardize typography, controls, focus treatment, and semantic colours. Header: brand, Destinations, Packages, About, Enquire, account action. Hero: clear value proposition, destination/package discovery, enquiry CTA. Secondary sections: featured active packages, process, service/visa support boundaries, proof/trust. Remove or relabel unsupported email capture. Loading should preserve hero geometry; errors in package sections should have retry/fallback; mobile navigation should be a proper sheet. Keep the chatbot only on customer/public routes.

### `/about`

**Audience/job:** prospect evaluating trust and service model.

**Current:** animated editorial page with oversized statistics and values.

**Problems:** hard-coded marketing statistics may imply evidence not held by the system; heavy animation and low-opacity typography; no operationally useful next step until late in the page.

**Target:** concise story, actual service capabilities, clearly sourced proof points, team/service process, and enquiry CTA. Do not display unsupported business metrics. Respect reduced motion.

### `/destinations` and `/destinations/[city]`

**Audience/job:** explore where to travel and move into a relevant package/enquiry.

**Current:** attractive static destination cards/detail pages with region filtering, full-screen imagery, and large headings.

**Problems:** destination content is disconnected from database packages; filtering has no URL state; detail pages do not clearly connect to active package availability; imagery and text contrast need verification; static content can drift from the package catalogue.

**Target:** breadcrumb and compact destination header; active packages from the authoritative catalogue; practical highlights, best time, duration, and enquiry CTA; filter state in URL; explicit empty state when no active packages exist. Do not claim live availability until supplier inventory exists.

### `/packages`

**Audience/job:** compare active retail packages and enquire.

**Current:** fetches public package API, supports filters, and renders image-heavy cards with robust loading/error/empty branches.

**Problems:** filter controls and cards consume substantial vertical space; no sort or URL persistence; “price per person” can be mistaken for a live quote; cards lack service inclusions/exclusions provenance; error lacks retry; package detail route is absent.

**Target:** sticky compact filter bar, results count, URL-backed filters/sort, compact comparison cards, clear “starting estimate” wording, and direct enquiry prefilled with package. A side sheet can show package facts until a supported package-detail route exists. Never present inventory, contract validity, or margin.

### `/enquire`

**Audience/job:** submit a travel enquiry.

**Current:** narrow form with basic server action and a raw Suspense fallback.

**Problems:** minimal context and trust; unclear authenticated/anonymous requirements; no step grouping; no source/package context summary; success and validation continuity are limited; no consent/privacy language; no save/recovery.

**Target:** one-page responsive form grouped into contact, trip, and preferences; package/destination context summary; field-level errors; phone-format help; explicit consent placeholder only after backend consent is implemented; submitting/success state that explains response expectations. Do not promise automated acknowledgement or SLA until durable automation exists.

### `/auth/login` and `/auth/signup`

**Audience/job:** customers sign in/up; provisioned staff sign in.

**Current:** strong split layout, Google and email options, audience-aware login, pending buttons, and clear auth errors.

**Problems:** customer/staff modes share a page but their provisioning rules are easy to miss; desktop marketing panel is large; small-screen brand continuity differs from public navigation; recovery/password reset is absent; session/account help is absent.

**Target:** compact auth card with explicit Traveler/Staff context, staff provisioning notice, Google only where valid, consistent brand token use, and visible route back. Add password recovery only when backend flow exists. Preserve server-rendered error/notice and pending feedback.

### `/admin` operational dashboard

**Audience/job:** signed-in staff; decide what requires attention now.

**Current:** permission-aware metrics, opportunity bars, follow-up list, recent leads, visa/package summaries, and accurate caveats around estimates.

**Problems:** card-heavy analytics precede work; no personal assignment scope exists; counts are global because backend scope is global; charts are decorative; no cross-module urgent queue; no “resume work” context; full tables are loaded and summarized server-side.

**Target:** compact header plus an “Attention” queue: overdue follow-ups, handoffs, document review, accepted proposals awaiting booking, and unassigned conversations, restricted to permissions. Secondary row: factual totals with definitions. Then recent/priority work as a dense list. Until assignment/SLA backend exists, label queues organization-wide rather than “My work.” No revenue, payments, or conversion claims beyond current estimated opportunity semantics.

States: skeleton matching queue rows; all-clear empty state; partial-data error per module; permission-limited explanation; narrow screens stack queue and hide secondary metrics first.

### `/admin/leads`

**Audience/job:** sales agent/admin; qualify enquiries, maintain context, schedule the next action, and progress valid lifecycle commands.

**Current:** searchable/filterable table, create/edit modal, lifecycle icon actions, finance-aware columns, AI/WhatsApp side panel, global automation control.

**Problems:** no lead detail workspace; row actions hide command meaning; prompts collect reasons; AI/messages open in an overlay detached from record facts; no visible activity timeline; tasks, trips, travelers, and conversation require other routes; selected lead query support is not a complete detail model; global messaging setting is misplaced.

**Target:** three-region desktop workspace: filterable lead list/table, selected lead detail, contextual right rail. Detail header shows stage, destination, customer/contact evidence, assigned agent if supported, next follow-up, and one recommended valid command. Tabs/sections: Overview, Conversation, Tasks, Trip, Travelers/visa links, Activity. Use command dialogs for qualification/loss/reopen with consequence copy and required reason. AI is a clearly non-authoritative brief/draft with source time/model and approve/edit/dismiss. Keep financial fields permission-gated. URL owns selection and filters.

Do not add opportunity value history, SLA, owner routing, consent, or quote builder until corresponding backend aggregates exist.

### `/admin/follow-up`

**Audience/job:** staff managing scheduled sales/operational work.

**Current:** summary counts, filters/search, create/edit modal, lifecycle buttons, category distinction, and domain command calls.

**Problems:** work is grouped as cards rather than a time/priority queue; ownership is absent in backend; completion/cancellation/reschedule use prompts; no calendar/day grouping; linked lead context is shallow; no conflict resolution UI.

**Target:** Today/Overdue/Upcoming/Completed views with compact rows grouped by date, priority, category, channel, linked record, and current state. A detail side sheet shows lead/trip context, notes, history, and explicit Complete/Reschedule/Cancel dialogs. “My tasks” must wait for task ownership. Calendar view is optional after list usability is proven.

### `/admin/inbox`

**Audience/job:** communication agent; triage, reply, hand off, assign, resolve, and understand customer context.

**Current:** most mature workspace: conversation views, list, message thread/composer, AI context rail, assignment, notes, tasks, activity, handoff and delivery states.

**Problems:** four simultaneous columns are too dense below large desktop; left “AI workflow” promo wastes operational space; search/views are not URL-backed; no explicit load/error/empty state for every pane; message timestamps are absent; template/window state is not prominent; generated draft provenance is weak; resolving uses fixed reasons; no keyboard triage.

**Target:** desktop three-pane Front-like layout: compact conversation views integrated above list, thread, contextual rail. On tablet/mobile, list → thread → details as separate navigable panels. Thread header shows assignment, handoff, automation state, and resolve action. Messages show timestamp, sender/direction, provider status/failure. Composer clearly distinguishes free-form versus approved-template requirements based on backend response. AI suggestions remain editable and never auto-send. Add keyboard shortcuts after focus/announcement semantics are established.

### `/admin/clients` traveler workspace

**Audience/job:** operations staff; maintain travel parties, profiles, document metadata, and linked cases.

**Current:** effective list/detail split with party status, member cards, documents, visas, emergency contact and profile completion indicators.

**Problems:** page is named Travelers while stable Customer records are separate; no customer identity/contact evidence is shown; status change is a direct select despite lifecycle commands; document actions rely on generic fixed reasons; missing/permission states can resemble loading; no persistent URL selection; long detail scroll.

**Target:** until Customer 360 exists, explicitly call this “Travel parties.” Detail header shows party state and linked lead/customer when available. Sections or tabs: Members, Documents, Visa cases, Preferences, Emergency contact, Activity. Use a lifecycle action menu/dialog rather than direct status select. Protected passport data stays permission-gated and visually marked. Customer identity resolution/merge/link actions belong in future Customer 360, not here.

### `/admin/visas` and `/admin/visas/[id]`

**Audience/job:** visa specialist; collect/review requirements, move a case through valid stages, and publish safe customer updates.

**Current:** dense visa table with search/status/progress, application modal, detail route, checklist readiness, valid document actions, lifecycle activity, and explicit distinction between readiness and government decision.

**Problems:** table actions and status cues do not emphasize blocked cases; passport number appears in operational forms/list context and needs stricter minimization; checklist component is compressed into dense markup; document review uses generic reason; no secure file preview/upload because backend is absent; lifecycle command hierarchy is not prominent.

**Target:** queue views for Needs documents, Awaiting review, Ready, Submitted, Decision, Completed. Detail workspace header shows authoritative stage, derived readiness, publication state, customer/traveler, and next valid command. Main column: checklist grouped by status; side rail: case facts and activity. Reason dialogs for reject/replacement; evidence/reference fields for submission/decision. Show metadata only and an “upload unavailable” explanation until private storage exists.

### `/admin/trips`

**Audience/job:** sales/operations staff; create/revise a proposal, review acceptance, and confirm the temporary booking workflow.

**Current:** server-rendered cards for eligible leads/trips, inline proposal forms, acceptance facts, customer link copy, and command-specific warnings.

**Problems:** mixes lead candidates and trip records in one card feed; inline long forms make scanning difficult; no list/detail selection; “booking” can be overinterpreted despite disclaimers; no proposal history comparison; related tasks and audit are not shown.

**Target:** split queue: Qualified leads needing proposal, Proposed/awaiting customer, Accepted/needs confirmation, Booked. Detail workspace shows current revision, itinerary/terms, quoted estimate, target date, acceptance evidence, generated tasks, and activity. Create/revise in a focused sheet; confirm booking dialog repeats the exact limited effects. Do not show supplier confirmation, reservation, invoice, payment, or availability until implemented.

### `/admin/packages`

**Audience/job:** catalogue manager; maintain package content and publication state.

**Current:** search/filter, image cards, long create/edit modal, explicit publish/unpublish/retire/restore commands.

**Problems:** card grid is inefficient for a catalogue; lifecycle commands use prompts; features are comma-separated; no preview of public result; image URL lacks validation/preview failure handling; no audit history; price wording lacks validity/currency context.

**Target:** compact table/list with image thumbnail, location, duration, estimate, public state, updated time, and action menu. Detail/editor sheet with Basics, Itinerary/features, Media, Pricing, and Publication sections. Public preview uses existing customer card. Lifecycle command dialogs explain visibility. Supplier cost, margin, departures, availability, and seasonal rates must remain absent until backend support exists.

### `/admin/agents`

**Audience/job:** administrator; provision staff, grant capabilities, suspend/reactivate, and understand reassignment impact.

**Current:** account list, permission chips, workload counts, create/edit modal, lifecycle commands, and admin-only route.

**Problems:** permissions are raw identifiers; no grouping by business capability; suspension reason uses a prompt; reassignment consequences are not previewed; copy still mentions the legacy service-role key; no activity history or last access; no search/filter; cards consume space.

**Target:** staff table with status, business-role summary, capability groups, active assignments, and action menu. Detail side sheet: profile, grouped permissions, workload, lifecycle history, and suspension dialog with reassignment choice/impact. Do not claim session revocation, branch/team scope, last login, or managerial hierarchy until supported.

### Settings

**Current:** no route. Global WhatsApp automation is embedded in Leads.

**Target:** add only after shell primitives: an admin Settings area containing implemented messaging policy and environment/readiness indicators that can be safely exposed. Version/reason conflict UI is required. Organization, integrations, consent, templates, and AI policy settings remain roadmap items until backend support exists.

### `/portal` and `/trips`

**Audience/job:** authenticated customer; understand proposals, travelers, documents, visas, and required actions.

**Current:** `/portal` has useful trip, traveler, document, visa, and next-action sections; `/trips` duplicates a simpler proposal view. Proposal acceptance is implemented. Portal uses verified-email compatibility while stable identity migration continues.

**Problems:** no persistent portal navigation; no secure document upload; action links jump to sections but cannot complete uploads; status vocabulary is internal; cards are long on mobile; duplicated trip route; visibility/ownership limitations are invisible; customer cannot update profile/preferences.

**Target:** portal shell with Overview, Trips, Travelers, Documents, Visa updates, and Help. Overview leads with required actions and upcoming journey. Proposal acceptance uses a confirmation summary of revision and estimate. Documents explicitly show metadata/request state and unavailable upload until storage exists. Friendly customer status copy maps from authoritative states without inventing decisions. Consolidate `/trips` into the portal route model after route compatibility review.

## 5. Proposed staff information architecture

```text
TravelDesk
├─ Home / Attention
├─ Inbox
├─ Sales
│  ├─ Leads
│  └─ Follow-ups
├─ Operations
│  ├─ Trips
│  ├─ Travel parties
│  └─ Visas
├─ Catalogue
│  └─ Packages
├─ Customers (future Customer 360; hidden until usable)
└─ Administration
   ├─ Agents
   └─ Settings
```

Navigation must remain filtered by existing permissions. Group labels and destinations should disappear when the user has no accessible child route. The shell should provide a mobile trigger, current page/record context, and account controls. Global search and recents should be introduced only after search scope and authorization are defined.

## 6. Shared workspace model

Use four composable page shapes rather than bespoke pages:

1. **Queue:** page header, saved/basic views, filters, dense rows, bulk action only where backend commands support it.
2. **List/detail:** resizable or fixed list, selected record header, detail content, contextual rail; selection and filters encoded in URL.
3. **Record detail:** breadcrumb, authoritative state, next valid command, facts, related records, activity.
4. **Editor:** side sheet for ordinary fields; confirmation/command dialog for lifecycle changes; full page only for truly long, recoverable workflows.

Every record workspace should answer: What is this? What state is it in? What is blocking it? What should I do next? What happens if I do it? What changed recently? Which related records matter?

## 7. First independently implementable slice

Start with **UI-02A: shared CRM shell and page-state primitives**, without redesigning business screens. It is independent of missing backend aggregates and creates the foundation for every later slice.

Scope:

- normalize CRM typography, neutral surfaces, spacing, semantic status tokens, content width, and focus treatment;
- create `WorkspaceHeader`, `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingRows`, `CommandDialog`, and an accessible responsive admin navigation shell;
- add consistent admin route error/loading boundaries;
- move no business command and change no domain behaviour;
- migrate only the admin shell and one low-risk page frame (Agents or Packages) as a visual/interaction proof.

Success is measured by keyboard navigation, consistent geometry across viewport sizes, no permission regression, and zero changes to API/domain behaviour—not by screenshots alone.
