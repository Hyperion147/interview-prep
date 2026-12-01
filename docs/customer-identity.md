# Stable customer identity foundation

`customers.id` is the durable CRM identity. A customer is the purchaser or service recipient; a traveler is a person participating in travel. They may overlap, but names or contact equality never merge them.

Contact points preserve display and normalized values. Email normalization trims and lowercases without removing dots or plus aliases. Phone normalization accepts only explicit, valid-looking E.164 input; local or ambiguous numbers are sent to review. Contact values may be shared, so lookup indexes are not global uniqueness constraints. Verification state is evidence controlled by future explicit commands, not ordinary profile edits.

Portal ownership authority is `Supabase subject → active customer_auth_identities row → customer`. Email changes cannot transfer that link. Only administrators may create links through the minimal API, and conflicts fail closed. Existing email-based portal paths remain legacy compatibility until records receive reviewed customer relationships; they are not considered stable ownership.

Leads, traveler groups and visas have nullable customer relationships. Conversations, follow-ups and trips derive through leads. Travelers and documents derive through their operational parents. Migration 0008 does not populate these fields.

The reconciliation script is read-only, requires `RECONCILIATION_DATABASE_URL`, opens a read-only transaction and outputs counts rather than PII. Shared contacts, insufficient evidence and ambiguous auth ownership require human review. No automatic merge exists.

Future organizations must own customers and scope matching, contact rules and identity links. This release deliberately remains single-company and must not later match contacts across organization boundaries.
