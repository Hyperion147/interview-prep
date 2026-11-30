# TravelDesk — Project Learning and Interview Guide

## 1. Project overview

TravelDesk is a full-stack travel-agency CRM prototype built with Next.js, PostgreSQL/Supabase, Drizzle ORM, the WhatsApp Cloud API, and Gemini.

It supports:

- Customer enquiries
- Lead and follow-up management
- Agent administration
- WhatsApp conversations
- AI lead summaries and replies
- Travel packages
- Travelers and visa cases
- Basic trip proposals
- A customer portal

The project has two main sides:

- A public customer-facing travel website
- A protected CRM dashboard under `/admin`

The simplest honest description is:

> TravelDesk is a vertical CRM for travel agencies. It connects customer acquisition, agent workflows, WhatsApp communication, AI-assisted lead handling, travel packages, travelers, visas, proposals, and a customer portal. Its next stage is separating the prototype models into production-grade customer, quotation, booking, supplier, finance, and automation domains.

## 2. Technology stack

- Next.js 16
- React 19
- TypeScript
- Supabase Auth
- Supabase PostgreSQL
- Drizzle ORM
- shadcn UI and Base UI
- Gemini API
- Meta WhatsApp Cloud API
- Sonner notifications
- Server Components
- Route handlers
- Server actions
- Suspense and skeleton loading states

The application is currently a modular monolith: the UI, APIs, database access, authentication, and domain logic live in one Next.js application.

That is appropriate at the current stage. Microservices would add distributed-system complexity without solving the product’s immediate domain and reliability problems.

## 3. Users and roles

The current authentication roles are:

- `user`: customer
- `agent`: travel agent
- `admin`: travel agency administrator

Admins and agents operate the CRM. Customers browse packages, submit enquiries, sign in, and access the customer portal.

The future authorization model should add operational personas and scopes:

- Owner or executive
- Sales manager
- Sales agent
- Operations specialist
- Visa specialist
- Finance user
- B2B manager
- Partner agent
- Customer

Authorization should eventually depend on organization, branch, team, record ownership, permission, and temporary delegation—not only a global role.

## 4. Public website

Customers can:

- Browse the landing page
- View travel packages
- Sign in with Google
- Submit travel enquiries
- Open the customer portal
- Use the travel chatbot

The chatbot:

- Answers only application and travel-related questions
- Uses Gemini
- Rejects unrelated questions
- Limits guests to three queries per day
- Limits authenticated users to ten queries per day

## 5. Authentication and authorization

Implemented:

- Google authentication for customers
- Email/password authentication for staff
- User, agent, and admin roles
- Agent permission configuration
- Protected admin routes
- Authentication-aware landing-page buttons
- Admin-controlled agent creation and deletion

Current limitation:

Authorization is permission-based but not sufficiently record-scoped. For example, an agent with lead access can generally access all leads rather than only leads belonging to the agent, team, branch, or organization.

The production model should enforce authorization at three levels:

```text
Can this role perform this action?
    ↓
Can this user access this organization or branch?
    ↓
Can this user access this specific record?
```

Hiding a UI button is not authorization. Every API and domain command must enforce these checks server-side.

## 6. Lead management

Implemented:

- Lead CRUD
- Lead status management
- Lead source and destination data
- Estimated value
- Notes
- Follow-up dates
- Lead inbox
- Agent assignment
- Activity tracking
- AI summaries
- WhatsApp messaging

The current pipeline resembles:

```text
new → contacted → qualified → proposal_sent → won/lost
```

The main limitation is that the `leads` table combines several concepts:

- Customer identity
- Enquiry
- Sales opportunity
- Pipeline state

A production CRM should separate them:

```text
Customer
    ↓ has many
Enquiries
    ↓ may create
Opportunities
    ↓ may receive
Quotes
    ↓ may convert into
Bookings
```

Why this matters: one customer can make many enquiries over several years, and not every enquiry becomes a sale.

## 7. Follow-up management

Implemented:

- Follow-up CRUD
- Due dates
- Priorities
- Communication channels
- Completion state
- Outcomes
- Automatic follow-up creation in some intake and AI workflows

Missing production capabilities:

- Assigned owner
- Team queue
- Recurrence
- SLA timers
- Escalation
- Dependencies
- Durable scheduled jobs
- Work calendars and time zones

Follow-ups should eventually become a general task model that supports sales, visa, operations, finance, and customer-service work.

## 8. WhatsApp integration

This is one of the strongest areas of the current application.

Implemented:

- Meta webhook verification
- Webhook signature checking
- Incoming-message parsing
- Duplicate event protection
- Message persistence
- Delivery-status processing
- Lead creation from incoming messages
- Existing-lead detection by normalized phone number
- AI-generated replies
- Human-handoff detection
- Staff inbox
- Manual replies
- AI enable/disable controls
- Failure-created follow-up tasks

### Current WhatsApp path

```text
Customer sends a WhatsApp message
    ↓
Meta sends a webhook
    ↓
Signature and phone configuration are verified
    ↓
Event and message IDs are checked for duplicates
    ↓
Phone number is matched to an open lead
    ↓
A lead is created if required
    ↓
The message is saved
    ↓
Sensitive or human-request messages create a staff task
    ↓
Other messages may receive a Gemini-generated reply
    ↓
The conversation appears in the CRM inbox
```

### Why webhook idempotency matters

Meta may deliver the same webhook more than once. Provider event and message IDs must therefore be stored and checked. Processing the same event twice must not create duplicate messages, leads, tasks, or replies.

### Main production limitation

The route currently acknowledges the webhook and performs work using Next.js `after()`. A server crash after the HTTP response but before processing finishes can lose the work.

The production path should be:

```text
Webhook received
    ↓
Signature verified
    ↓
Event and durable job committed to PostgreSQL
    ↓
HTTP 200 returned
    ↓
Worker claims the job
    ↓
Message, AI, lead, and reply processing occurs
    ↓
Retries or dead-letter handling on failure
```

## 9. Gemini lead intelligence

Implemented:

- Structured lead summaries
- Lead scoring
- Missing-information detection
- Suggested next actions
- Suggested WhatsApp replies
- Bounded message and task history
- JSON output validation
- Retry and timeout handling
- AI history storage
- Some automatic follow-up creation

Current risk:

AI can influence authoritative lead fields and stages. AI output is probabilistic, so it should normally recommend changes while a deterministic domain service or staff member approves them.

A better lead-intelligence panel should display:

- Customer intent
- Known travel details
- Missing information
- Buying signals
- Risks
- Recommended next action
- Suggested reply
- Source records supporting each conclusion

AI is suitable for:

- Summarization
- Information extraction
- Classification
- Reply drafting
- Next-action recommendations

AI should not independently:

- Accept a quote
- Confirm supplier inventory
- Record a payment
- Issue a refund
- Approve a visa document
- Merge customers
- Change legal consent

## 10. Travel packages

Implemented:

- Package CRUD
- Public package pages
- Supabase-backed data
- Package seeding
- Public package display

Current limitation:

A package is mainly a retail package record with a price. A complete travel product domain needs:

- Hotels
- Flights
- Transfers
- Activities
- Suppliers
- Supplier contracts
- Seasonal rates
- Cost price
- Selling price
- Taxes
- Markup and margin
- Availability periods

The quote must remember the exact supplier cost and selling-price snapshot used at the time it was created.

## 11. Travelers and customer portal

Implemented:

- Traveler groups
- Traveler records
- Document metadata
- Visa checklists
- Customer trip portal
- Proposal acceptance
- Basic trip and visa visibility

Current limitation:

Portal ownership is determined using the authenticated user’s email address. Email is mutable and is not a safe long-term relationship.

The correct relationship is:

```text
Supabase Auth user
    ↓ linked through a stable identity record
Customer
    ↓ owns
Bookings, travelers, visas, invoices, documents, and conversations
```

This prevents a changed email address from losing access or accidentally receiving access to another customer’s data.

## 12. Visa management

Implemented:

- Visa application CRUD
- Visa details
- Document status
- Checklist management
- Progress display
- Customer-facing visibility

Current limitations:

- Visa identity data is duplicated
- Applications are not reliably linked to a stable customer and traveler
- Progress can be manually overwritten
- Document completion and government processing are mixed
- No secure upload and review pipeline exists
- No appointment, submission, fee, or decision history exists

A stronger visa lifecycle is:

```text
draft
→ documents_pending
→ document_review
→ appointment_scheduled
→ submitted
→ decision_pending
→ approved/rejected
→ delivered
```

Checklist completion should be derived from checklist records. It should not be an independently editable percentage.

## 13. Trips, proposals, and bookings

The current path is:

```text
Lead
→ proposal created
→ customer accepts
→ staff confirms booking
→ staff records payment
```

Customers can accept a proposal through the portal.

The limitation is that this lifecycle is stored in one `trip_workflow` record per lead. It combines:

- Proposal
- Customer acceptance
- Booking
- Payment

This cannot correctly support:

- Multiple quotes
- Quote revisions
- Multiple trips per customer
- Supplier reservations
- Partial payments
- Multiple invoices
- Amendments
- Cancellation
- Refunds
- Supplier penalties

The target separation is:

```text
Opportunity
    ↓
Quote
    ↓ has immutable versions and line items
Accepted quote version
    ↓
Booking
    ↓ has supplier reservations
Invoice
    ↓ receives allocations from
Payments
    ↓ may create
Refunds
```

## 14. Website enquiry path

```text
Authenticated customer
    ↓
Enquiry form
    ↓
Server-side validation
    ↓
Phone normalization
    ↓
Database advisory lock
    ↓
Search for an existing open lead
    ↓
Create or reuse a lead
    ↓
Create a follow-up
    ↓
Display success
```

Good parts:

- Server-side validation
- Transactional lead and follow-up creation
- Phone normalization
- Concurrency protection through an advisory lock

Missing parts:

- Anonymous enquiry support
- A stable customer record
- Separate enquiry history
- Consent tracking
- Detailed campaign attribution
- Automatic rule-based assignment
- SLA monitoring

## 15. Manual lead path

Staff can create leads through the admin interface.

The problem is that manual creation does not pass through exactly the same intake workflow as website and WhatsApp leads. It can miss deduplication, follow-up creation, or activity events.

All channels should use one intake service:

```text
Website ───┐
WhatsApp ──┼─→ Unified intake service
Manual ────┤
Referral ──┘
```

Channel-specific routes should translate their input and then call the same domain service.

## 16. Repeat-customer behavior

The current system searches for an open lead using the customer’s normalized phone number.

If an open lead exists, the system may reuse it. If an earlier lead is already won or lost, a new enquiry becomes a separate unrelated lead.

The application therefore cannot reliably answer:

- How many trips has this customer booked?
- What destinations do they prefer?
- Which travelers usually travel with them?
- What is their lifetime value?
- Which visas and documents already exist?
- What was discussed during previous enquiries?

The solution is a Customer 360 model:

```text
Customer
├── Contacts and consent
├── Enquiries
├── Opportunities
├── Conversations
├── Travelers
├── Quotes
├── Bookings
├── Visa cases
├── Invoices and payments
└── Activities
```

## 17. Financial correctness

The current “record payment” action changes the trip stage to `paid` without creating an actual financial transaction.

That is not safe for production.

A real financial model should support:

```text
Invoice: ₹100,000
Payment 1: ₹30,000
Payment 2: ₹40,000
Remaining balance: ₹30,000
Refund: ₹10,000
Net collected: ₹60,000
```

Required records include:

- Invoice
- Invoice lines
- Payment
- Payment allocation
- Credit note
- Refund
- Provider transaction
- Reconciliation exception

Issued invoices, successful payments, and refunds should be immutable financial facts. Corrections should be represented by new balancing records rather than rewriting history.

## 18. Target end-to-end CRM workflow

```text
Customer/contact identified
    ↓
Enquiry captured
    ↓
Duplicate check
    ↓
Opportunity created
    ↓
Agent assigned
    ↓
Response SLA started
    ↓
Customer qualified
    ↓
Requirements collected
    ↓
Supplier rates checked
    ↓
Quote version created
    ↓
Margin approval, if required
    ↓
Quote sent
    ↓
Customer views and accepts the exact version
    ↓
Booking created
    ↓
Supplier reservations confirmed
    ↓
Travelers and documents collected
    ↓
Visa cases processed
    ↓
Invoice issued
    ↓
Payments allocated
    ↓
Departure readiness checked
    ↓
Trip completed
    ↓
Feedback and repeat-sales workflow
```

Every arrow represents a validated domain transition—not a freely editable status field.

## 19. Recommended implementation order

### Phase 0: Make the system safe

1. Introduce versioned database migrations.
2. Add organization and record-scoped authorization.
3. Introduce stable customer identities.
4. Add durable webhook jobs and a transactional outbox.
5. Replace broad updates with validated commands and audited transitions.
6. Replace the paid flag with real financial records.
7. Add secure private document storage.

### Phase 1: Complete the travel workflow

1. Separate customers, enquiries, and opportunities.
2. Build unified tasks and SLAs.
3. Add quote versions and quote lines.
4. Add suppliers, contracts, rates, and reservations.
5. Introduce a real booking aggregate.
6. Implement invoices, payments, refunds, and reconciliation.
7. Complete the visa lifecycle.
8. Complete the customer portal.

### Phase 2: Operational automation

- Rule-based lead assignment
- SLA escalations
- Quote expiry
- Supplier reminders
- Payment reminders
- Visa document reminders
- Notification center
- B2B partner workflows
- Trusted dashboards
- Governed AI copilot

### Later phases

Defer these until the core architecture is stable:

- Microservices
- White-label portals
- Configurable workflow builders
- Predictive lead scoring
- Advanced forecasting
- Highly autonomous AI
- Numerous complex supplier API integrations

## 20. Current production-readiness assessment

| Area | Current maturity |
|---|---|
| Public website | Functional |
| Authentication | Functional; needs stronger authorization and session tests |
| Lead CRUD | Functional |
| Follow-ups | Functional baseline |
| WhatsApp intake | Strong prototype |
| AI summaries and replies | Functional prototype |
| Packages | Functional basic catalog |
| Travelers | Functional baseline |
| Visa management | Functional prototype |
| Customer portal | Basic |
| Quotes | Rudimentary |
| Bookings | Rudimentary |
| Payments and refunds | Not production-ready |
| Suppliers | Missing |
| B2B workflows | Missing |
| Durable automation | Missing |
| Tenant isolation | Missing |
| Automated testing | Insufficient for production |
| Overall | Alpha/prototype |

The current application should not yet be trusted for:

- Real payment accounting
- Partial payments and refunds
- Booking cancellation
- Supplier financial commitments
- Multi-organization use
- Strict agent record isolation
- Production passport/document storage
- High-volume background automation
- Financial reporting

## 21. How to explain the project to a recruiter

> I built a vertical CRM for travel agencies rather than a generic CRUD dashboard. The application has a public travel website, a role-based staff dashboard, lead and follow-up management, a WhatsApp shared inbox, Gemini-powered lead summaries and replies, travel packages, traveler and visa management, and a customer portal.
>
> Incoming WhatsApp messages are signature-verified, deduplicated, persisted, and associated with leads. The system detects when human intervention is required and can otherwise generate constrained travel-related replies through Gemini. Website enquiries use transactional intake logic and phone-based concurrency protection.
>
> I also analyzed the difference between the working prototype and a production CRM. The current model combines customer, enquiry, and opportunity data in leads, and combines quote, booking, and payment state in a trip workflow. The production architecture separates these into explicit domain aggregates and adds durable background jobs, record-level authorization, quote versioning, supplier reservations, financial reconciliation, and secure document handling.

## 22. Common recruiter questions

### Why use a modular monolith?

The workflows require strong transactions, and the product is not large enough to justify distributed-system complexity. Well-defined modules can be extracted later if scale or organizational ownership requires it.

### Why use a transactional outbox?

Database changes and outgoing side effects must remain consistent. For example, a lead update and its WhatsApp notification should either both be committed for processing or neither be committed.

The business transaction writes an outbox event in the same database transaction. A worker later processes that event with retries and idempotency.

### Why separate customer and lead?

A customer is a long-term identity. An enquiry is one request. An opportunity is the commercial sales process. One customer can have many enquiries, opportunities, and bookings.

### Why version quotes?

A customer must accept an exact, immutable price and itinerary. Editing the same quote after it was sent destroys the commercial history and makes it impossible to prove what was accepted.

### Why should AI not directly update authoritative records?

AI output is probabilistic. It is useful for extraction, summarization, and drafting, but financial, legal, and operational state requires deterministic validation and, for important decisions, human approval.

### How is WhatsApp idempotency handled?

Provider event and message identifiers are stored and checked so retries do not create duplicate messages or leads. The remaining improvement is moving all processing to durable jobs before acknowledging the webhook.

### What is the biggest technical debt?

The `leads` and `trip_workflow` models. They enabled rapid end-to-end prototyping, but they now need to be separated into customer, enquiry, opportunity, quote, booking, reservation, invoice, payment, and refund aggregates.

### Why use database transactions?

Related business changes must succeed or fail together. For example, creating an enquiry, opportunity, assignment, SLA task, and outbox event should not leave half-created records if one operation fails.

### Why is record-level authorization important?

A permission such as `leads:read` only answers what type of action a user may perform. It does not determine which organization, branch, team, or individual records that user may access.

### What should be measured?

- Time to first response
- Assignment time
- SLA breach rate
- Stage aging
- Quote turnaround and acceptance
- Booking conversion
- Gross margin
- Cash collected and outstanding
- Cancellation and refund leakage
- Visa processing time
- WhatsApp delivery and response latency
- Repeat-customer rate
- Automation retry and failure rates
- AI latency, cost, adoption, and factual accuracy

## 23. Key architectural lessons

1. CRUD completion is not workflow completion.
2. Business concepts should not be collapsed into generic status fields.
3. External webhooks are at-least-once and require idempotency.
4. Acknowledged background work must be durable.
5. Authentication and record authorization are different concerns.
6. Mutable email addresses should not define data ownership.
7. Financial facts require immutable records and reconciliation.
8. Quotes require versions because customer acceptance has commercial meaning.
9. AI should assist deterministic workflows rather than replace their controls.
10. Dashboards are trustworthy only when metric definitions and source events are explicit.
11. Sensitive travel documents need private storage, access logs, scanning, and retention policies.
12. A modular monolith is often a better early architecture than premature microservices.

## 24. Related planning document

The detailed architecture audit, workflow catalogue, security findings, state machines, implementation tasks, and P0–P4 milestones are maintained in [TODO.md](TODO.md).
