# Security

Principles only — no RLS policy text, no SQL, in this document. Concrete policies are written per
feature during implementation, following these principles.

## Authentication

- Supabase Auth is the identity provider.
- MVP supports two sign-in/account-creation methods: Google OAuth and email/password (including
  password recovery). Both are in scope from the start, not a later addition (see ADR-018).

## Authorization

- Row Level Security (RLS) is mandatory for every table holding user-owned data — no exceptions.
- Every user-owned row must be scoped to the authenticated user (`auth.uid()`-equivalent ownership
  check), enforced at the database boundary.
- Database authorization is authoritative — application code MUST NOT be relied upon as the only
  guard against cross-user data access (Constitution Principle IV / Architecture Layering).

## Credentials and secrets

- The Supabase service-role key (or any privileged/admin credential) must never be embedded in, or
  reachable from, the mobile client.
- Environment/secrets discipline: secrets live in environment configuration appropriate to
  build/deploy tooling (e.g. EAS secrets), never committed to the repo.

## Privacy

- The app stores personal, social, and financial information about the user and the people they
  interact with. This data is sensitive even though the app is "not banking software" — treat it
  with banking-adjacent care regardless of product framing.
- Data about a Person is entered by the User about that Person — the Person is not necessarily an
  app user themselves and has not separately consented; minimize what's stored to what the product
  actually needs. A Person record holds only: a required name, and optionally one phone number, a
  short free-text relationship label, and free-text notes (002 Persons data model). No other
  contact fields, identifiers, or imported contacts; balance is derived, never stored.
- Relationship and notes are user-written free text about a third party: owner-only like every
  other Person field (same RLS), never logged, never sent to any service beyond Supabase, and
  never shown outside the owner's own screens.

## Account deletion

- Users can request deletion of their account. Upon explicit confirmation, the user's owned
  application data is **permanently deleted** — no application-level retention period is required
  for MVP (ADR-016).
- Exact Supabase/Auth deletion implementation (e.g. cascade via foreign keys, an Edge
  Function/admin API call, order of operations) belongs to the later account/auth feature plan —
  not decided here.

## Least privilege

- Client code and any service integration should request/hold only the access it needs (e.g.
  OAuth scopes limited to what sign-in requires).

## Session/token handling

- Session and token handling is delegated to Supabase's supported client mechanisms (its SDK's
  session storage/refresh) rather than custom-built token handling.

## Out of scope for this document

- Actual RLS policy definitions (SQL) — written during each feature's implementation, once its
  data model is finalized.
- Threat modeling detail beyond the principles above — can be added later if warranted.
