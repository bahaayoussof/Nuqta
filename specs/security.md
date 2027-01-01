# Security

> **Partly out of date.** Constitution 2.0.0 removed Supabase, sign-in and server sync (ADR-029).
> Out of date below: Authentication, Authorization (RLS), the Supabase key, Account deletion, Session
> handling, per-account stores and sync. Today records leave the phone only through the user's own
> Drive backup or something the user sends or exports, and never go into a log, an error message or
> Sentry (ADR-030). The current rules are in constitution Principle IV and `.claude/rules/security.md`.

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
- Deletion outcome record (ADR-025): `public.account_deletions` keeps only a request id, a
  verifier hash of a secret held by the requesting device, and timestamps; its user id is nulled
  in the same transaction that deletes the account. RLS is on with no policies and no client
  privileges — only the `delete-account` Edge Function (service role) reads or writes it. Its
  status can be read only with the device's secret; a wrong secret and an unknown request look
  identical. Creating a record requires the account's own validated session.
- Local data on deletion (ADR-025, ADR-026): the app treats an account as deleted only on server
  confirmation; until then sync is paused and the local data stays usable and intact. A confirmed
  deletion stops that account's sync for good (its queue is never sent to any account); the user
  chooses to keep the data on the device (local-only) or remove it (explicit confirmation).
  Removing local data is never presented as proof of the server-side deletion.

## Least privilege

- Client code and any service integration should request/hold only the access it needs (e.g.
  OAuth scopes limited to what sign-in requires).

## Session/token handling

- Session and token handling is delegated to Supabase's supported client mechanisms (its SDK's
  session storage/refresh) rather than custom-built token handling.

## Local data on the device (ADR-022, ADR-024)

- Offline-first entities (spec 004) are stored on the device in one local database per account,
  in app-private storage, protected by the operating system only (app sandbox + device file-based
  encryption). There is no app-level database encryption in this release.
- Per-account isolation: the app opens only the store of the current local account (the account
  last signed in on the device); another account never reads, syncs, or sends it. The server (RLS) stays the authorization boundary for every
  synchronized change.
- Removal: a user sign-out only on the explicit choice "Remove from this device and sign out" (no
  unsynchronized changes) or "Delete and sign out" (confirmed twice) — a sign-out alone never
  deletes local data — the user's confirmed "Remove from this device" after a confirmed deletion, and
  the confirmed "Remove saved data from another account" for an inactive store remove that
  account's local data from the device (protected against interruption). "Sign out and keep on
  this device" makes the store inactive instead. Removing an inactive store never touches the
  current account's store or session. Nothing else removes or locks local data.
- Store safety (ADR-027): newer-schema stores are never modified; removal deletes all four SQLite
  files.
- Transactions sync (ADR-028): RLS + composite FKs enforce reference ownership on the server.
- Lost device-state keys (IR-1; approach decided at planning level 2026-10-29, implementation and
  compatibility verification pending): a read-only `expo-file-system` scan finds files named
  `nuqta-<uuid>.db`; a file name never proves ownership, so discovered files are never opened,
  synced, reassigned, listed for removal or deleted. Ownership is established only when that
  account signs in and the store's `owner_user_id` matches. They are never exposed to another
  account. Local availability on this device stays separate from remote account authorization
  (the server, RLS).
- Account switching: signing in with another account keeps the previous account's data inactive
  and isolated; the new account never sees, syncs or inherits it. Inactive data is labelled only
  by the date it became inactive — no name, email or content of the other account is shown.
- Sync gating (ADR-026): an expired or rejected session, a `401`, or a network/server error only
  pauses synchronization — local use continues, nothing is deleted, and none of these is proof of
  deletion. Sync runs only with the current local account's own server-accepted session; another
  account's sign-in makes the old store inactive, and its data or queue is never reassigned to or
  sent with that account.
- **Accepted trade-off (user decision 2026-10-29, ADR-026)**: a rejected session or a deleted
  remote account does not lock the current local account's data. Anyone who can open the app on an
  unlocked device can use that data. The device lock screen is the accepted **primary** protection,
  not a complete one (no lock screen, or an unlocked device in another person's hands, exposes the
  data). No app-level local authentication or store lock is added. Local usability never means the
  remote account is still valid or authorized. Accepted at planning level — not a verified control.
- Backups: the local database files are excluded from cloud backup and device-to-device transfer.
  Release builds must not be debuggable.
- Record contents are never written to logs or the local sync log.
- Limitation: on a rooted or otherwise compromised device the local database is readable.

## Session storage limitations

- Session tokens are kept by the Supabase client in AsyncStorage: app-private, but not
  hardware-backed and not encrypted by the app. They are readable on a rooted device or in a
  debuggable build. A stolen refresh token gives server access to the account's data, independent
  of how the local database is protected.
- Unchanged by spec 004 (user decision D4); any change needs its own decision.

## Out of scope for this document

- Actual RLS policy definitions (SQL) — written during each feature's implementation, once its
  data model is finalized.
- Threat modeling detail beyond the principles above — can be added later if warranted.
