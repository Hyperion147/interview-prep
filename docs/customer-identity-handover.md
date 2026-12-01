# Stable customer identity handover

## Phase 2A implemented foundation

Migration 0008 introduces `customers`, `customer_contact_points` and `customer_auth_identities`. Leads, traveler groups and visa applications now accept nullable customer IDs. Existing rows remain unlinked: the migration does not infer identity, verification or ownership.

Active Supabase subjects are uniquely linked at the database level. Contacts deliberately are not globally unique because families and company representatives may share them. Customer creation and auth linking are atomic with sanitized audit history. The read-only reconciliation script reports ambiguity without exposing contact values or applying changes.

## Current relationship map

| Current record | Stable identifier | Current customer relationship |
|---|---|---|
| Supabase auth user | Auth UUID | application `users` row may share `auth_user_id`; business records do not reference it |
| Customer | customer UUID | stable identity independent of contacts, authentication, enquiries and travelers |
| Contact point | contact UUID | typed normalized evidence; shared values are allowed and verification is explicit |
| Auth identity | identity-link UUID | active Supabase subject explicitly owns one customer; email is not authority |
| Lead | lead UUID | nullable `customer_id`; legacy contact fields remain enquiry snapshots |
| Traveler group | group UUID | nullable `customer_id`; `customer_email` remains a compatibility snapshot |
| Traveler | traveler UUID | belongs to traveler group; repeats personal/passport-derived data |
| Trip workflow | lead UUID as primary/foreign key | lead relationship plus copied `customer_email`; itinerary/price/date are commercial snapshots |
| Visa application | visa UUID | nullable `customer_id`; submitted identity fields remain operational snapshots |
| Conversation/AI state | lead UUID | conversation is currently one-to-one with a lead |
| Follow-up | follow-up UUID | nullable lead FK; task purpose is category-based |
| Portal | Supabase verified email | still legacy compatibility; stable resolution service is available but loaders are not yet cut over |

## Migration prerequisites

1. Introduce `customers`, contact points and `customer_auth_identities` alongside existing tables; do not replace email ownership in one deployment.
2. Add nullable customer/contact foreign keys to leads, traveler groups, visas, trips/conversations and future enquiries.
3. Produce match candidates using normalized verified email and phone, but require review for ambiguous many-to-one matches. Open-lead phone dedupe is not proof of identity.
4. Backfill deterministic one-to-one matches first and retain match method, source record and reviewer provenance. Never silently merge conflicting people.
5. Dual-write stable relationships while retaining legacy email/phone snapshots for compatibility and audit.
6. Switch portal ownership to the auth-identity link only after cross-customer tests, invitation/recovery rules and email-change behavior pass.
7. Preserve proposal customer email, quoted terms, traveler details used for a booking, visa submission facts and message participants as historical commercial/operational snapshots where required; do not normalize away evidence.
8. Add merge/unmerge commands and an exception queue before removing legacy joins.

## Known data risks

- The same person may have multiple leads, emails or phone formats.
- Shared family email/phone values may represent multiple travelers.
- Visa data may disagree with lead or traveler profile data.
- Closed leads are not included in current phone deduplication.
- Mutable email currently changes portal reachability.
- There is no organization boundary to scope customer matching.

The next milestone should review reconciliation output, create an explicitly approved idempotent relationship application command, and cut portal/trip ownership to stable links. It must not introduce Customer 360, tenant redesign, finance or destructive merging.
