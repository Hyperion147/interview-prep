# Stable customer identity handover

## Current relationship map

| Current record | Stable identifier | Current customer relationship |
|---|---|---|
| Supabase auth user | Auth UUID | application `users` row may share `auth_user_id`; business records do not reference it |
| Lead | lead UUID | duplicates customer/contact/enquiry; open-lead dedupe uses normalized phone |
| Traveler group | group UUID | `customer_email`; optional `lead_id`; assigned agent is operational ownership |
| Traveler | traveler UUID | belongs to traveler group; repeats personal/passport-derived data |
| Trip workflow | lead UUID as primary/foreign key | lead relationship plus copied `customer_email`; itinerary/price/date are commercial snapshots |
| Visa application | visa UUID | email/phone/passport/name are duplicated strings; no customer/traveler FK |
| Conversation/AI state | lead UUID | conversation is currently one-to-one with a lead |
| Follow-up | follow-up UUID | nullable lead FK; task purpose is category-based |
| Portal | Supabase verified email | joins trip, traveler group and published visa rows by normalized email |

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

The next milestone should implement only the stable identity foundation and reviewed backfill—not Customer 360, tenant redesign, finance or a general CRM rewrite.
