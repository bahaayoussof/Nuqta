# Architecture / Product Decision Log

Lightweight ADR log. New decisions get a new entry with the next sequential number — existing
entries are not renumbered or silently edited; superseding an old decision adds a new ADR that
references it and updates the old one's Status to `Superseded by ADR-XXX`.

---

### ADR-001 — React Native + Expo
**Status**: Accepted

**Context**: Need a single codebase for Android (primary) with a path to iOS later, fast
iteration, and OTA-friendly builds.

**Decision**: Use React Native with Expo (Expo Router, EAS Build) as the app framework.

**Consequences**: Gains Expo's managed tooling and ecosystem; constrains some native-module choices
to what Expo supports well.

---

### ADR-002 — Supabase for authentication and cloud persistence
**Status**: Superseded by ADR-029

**Context**: Need auth + a relational cloud database with per-user authorization, without standing
up custom backend infrastructure.

**Decision**: Use Supabase (Auth + Postgres + RLS) as the backend.

**Consequences**: Row Level Security becomes the primary authorization mechanism (Constitution
Principle IV); no custom server to maintain for MVP.

---

### ADR-003 — Google Drive is not the primary data store
**Status**: Superseded by ADR-029

**Context**: Google Drive was considered as a lightweight, no-backend persistence option.

**Decision**: Google Drive is not used as the primary data store; Supabase is.

**Consequences**: Requires backend setup (Supabase) but gives proper multi-device sync, querying,
and authorization instead of file-based storage hacks.

---

### ADR-004 — No custom SQLite/Supabase sync engine in MVP
**Status**: Superseded by ADR-022

**Context**: Offline-first sync engines are complex and easy to get wrong (conflict resolution,
merge semantics).

**Decision**: MVP does not build a custom local-SQLite ↔ Supabase sync engine; the app talks to
Supabase directly (online-first).

**Consequences**: Simpler MVP (Constitution Principle II); offline support, if needed later, is a
separate future spec, not an MVP concern.

**Known gap (observed 2026-10-25, 003 Occasions emulator pass)**: lost response — the server saves
a create successfully but the response never reaches the app, so the app reports a network error
for a record that exists, and a user retry can create a duplicate. Input for the future
Offline-First / synchronization spec (idempotent writes via a client-generated id or request key,
reconciliation on retry). Not addressed in the MVP. Addressed by ADR-022 (client-generated ids +
`last_op_id` reconciliation).

---

### ADR-005 — TanStack Query owns remote/server state
**Status**: Accepted — amended by ADR-022 (local store is the read source for offline-first
entities; TanStack Query keeps the lifecycle).
Amended by ADR-029: there is no server; TanStack Query owns local reads and writes.

**Decision**: All server/remote data (fetch, cache, mutate, invalidate) goes through TanStack
Query.

**Consequences**: No parallel ad hoc fetch/cache logic; consistent loading/error/stale-data
handling across features.

---

### ADR-006 — Zustand is limited to transient UI/client state
**Status**: Accepted

**Decision**: Zustand stores only transient, client-only UI state (e.g. sheet open/closed, active
tab). It never holds or duplicates server data owned by TanStack Query.

**Consequences**: Avoids state duplication/desync bugs between two state systems.

---

### ADR-007 — Custom reusable design system instead of a full UI component library
**Status**: Accepted

**Context**: Off-the-shelf RN UI kits often fight the approved visual design and add bulk/lock-in.

**Decision**: Build a small, purpose-built design system (typed tokens + a focused component set)
rather than adopting a full third-party component library.

**Consequences**: More upfront component work, but full control over matching `specs/DESIGN.md`
and avoiding "one purpose, many components" drift.

---

### ADR-008 — Transactions are the financial source of truth and balances are derived
**Status**: Accepted

**Decision**: Balances are always computed from transaction history (`total_received -
total_paid`); no separately stored/editable balance field.

**Consequences**: Guarantees balance correctness by construction; requires efficient
aggregation but avoids an entire class of "balance out of sync with transactions" bugs.

---

### ADR-009 — Money uses precision-safe representation
**Status**: Accepted

**Decision**: Money amounts are represented as integer minor units conceptually (not floating
point decimals) throughout the domain and data model.

**Consequences**: Avoids floating-point rounding bugs in financial math; requires
minor-unit ↔ display-currency conversion at the UI boundary.

---

### ADR-010 — Arabic/RTL is first-class from the beginning
**Status**: Accepted

**Decision**: The app is built Arabic-first and RTL-first from day one, with English as a
first-class second language, rather than retrofitting localization/RTL later.

**Consequences**: All screens/components must be built with i18next + RTL-aware layout from the
start (Constitution Principle VI); no hardcoded user-facing strings.

---

### ADR-011 — Transaction–Occasion link is optional
**Status**: Accepted

**Context**: Not every money exchange happens in the context of a named social occasion; forcing
one would add friction to the core "record a transaction" flow.

**Decision**: A transaction may exist without an Occasion. Users are never forced to create or
select an Occasion to record a transaction.

**Consequences**: `occasion_id` on `transactions` is nullable/optional (`specs/data-model.md`).
Occasion-based grouping/filtering must handle transactions with no Occasion gracefully.

---

### ADR-012 — Person deletion uses archive/soft-delete semantics
**Status**: Superseded by ADR-033

**Context**: Persons referenced by transaction history cannot be hard-deleted without destroying
the user's own financial history.

**Decision**: Deleting a Person archives (soft-deletes) it rather than removing the row. A Person
referenced by transaction history is never cascade-deleted; existing financial history remains
intact. Archived Persons should not normally appear in active selection flows (e.g. picking a
person for a new transaction).

**Consequences**: `persons` needs an archived/active status marker (exact physical schema left to
implementation planning). Person-listing UI must filter by active status by default, while
transaction history/detail views must still resolve and display archived Persons correctly.

---

### ADR-013 — One preferred currency per user/profile, defaulting to EGP
**Status**: Accepted

**Context**: MVP targets a single-currency audience; supporting multiple currencies per user adds
conversion, display, and aggregation complexity with no MVP demand.

**Decision**: MVP uses one preferred currency per user/profile, not per-transaction. Default
product currency is EGP for the initial target audience. Multi-currency support is explicitly out
of scope for MVP.

**Consequences**: `profiles` carries a currency field; `transactions` does not. Money remains
precision-safe using minor units regardless of currency (ADR-009). Multi-currency is a future
spec, not an MVP concern.

---

### ADR-014 — No transaction edit audit trail in MVP
**Status**: Accepted

**Context**: Full change-history tracking (who changed what, previous values) is a meaningfully
larger feature than the MVP ledger needs.

**Decision**: `created_at` and `updated_at` on `transactions` are sufficient for MVP. Full
change-history/audit functionality is deferred.

**Consequences**: No audit table/log is built now; a future spec would introduce one if needed.

---

### ADR-015 — No transaction editing time window; no Occasion "closed" state in MVP
**Status**: Accepted

**Context**: Restricting edits after some time window or after an Occasion is marked "closed"
would add state and UX complexity not required for MVP.

**Decision**: Historical transactions may be edited at any time. Occasions do not have a "closed"
state that prevents transaction editing in MVP.

**Consequences**: No edit-window validation or Occasion-status gating is built in MVP; if
introduced later, it requires a new spec/ADR.

---

### ADR-016 — Account deletion is permanent, on explicit confirmation, no retention period
**Status**: Accepted

**Context**: A retention/grace-period model adds infrastructure (scheduled purge, "pending
deletion" state) not justified for MVP.

**Decision**: Account deletion permanently deletes the user's owned application data after
explicit user confirmation. No application-level retention period is required for MVP. Exact
Supabase/Auth deletion mechanics are decided in the later account/auth feature plan.

**Consequences**: Deletion UX must include an explicit, unambiguous confirmation step (no
"undo" expectation for MVP). `specs/security.md` documents this as policy; the auth/account
feature plan will detail the implementation.

---

### ADR-017 — Person names are not unique
**Status**: Accepted

**Context**: Real-world names collide often (e.g. common first names); requiring uniqueness would
create false conflicts and bad UX.

**Decision**: Multiple Persons may have the same name. Name uniqueness is not enforced. Duplicate
detection/merge functionality is out of scope for MVP.

**Consequences**: UI/selection flows must be designed assuming same-name Persons can coexist
(e.g. disambiguate via contact info or recent activity, not name alone) — a concern for the
`persons`/`transactions` feature specs, not resolved here.

---

### ADR-018 — Email/password is a first-class MVP sign-in method alongside Google
**Status**: Superseded by ADR-029

**Context**: An earlier pass (ADR-002 and `specs/security.md`) framed email/password as a
possible later addition, with Google OAuth as the only MVP method. That framing was a mistake —
not every user has or wants a Google account, and the `001-authentication` feature spec requires
both from the start.

**Decision**: MVP authentication supports exactly two methods, both required for launch: Google
OAuth and email/password (with password-based sign-up, sign-in, and forgot-password recovery).
Neither is deferred.

**Consequences**: `specs/security.md` is corrected to reflect this. The `001-authentication`
feature must implement Welcome/entry, Google sign-in, email/password sign-up and sign-in, and
password recovery, not Google alone. No other OAuth providers (Apple, Facebook, etc.) are added by
this decision — those remain out of scope.

---

### ADR-019 — `expo-web-browser` for the Google OAuth browser session
**Status**: Superseded by ADR-029

**Context**: `specs/001-authentication/research.md` (§Google sign-in) decides that Google sign-in
uses `supabase.auth.signInWithOAuth`, with the consent screen opened in Expo's in-app browser
session. `contracts/auth-service.md` requires `signInWithGoogle()` to report a user-cancelled
attempt as its own typed error (also `spec.md` US1 scenario 3 and task T026). No package in the
approved stack (`specs/architecture.md`) could do this: `expo-linking`, the only approved tool
that can open a URL, hands the consent page to the external browser and reports nothing back when
the user closes it, so it cannot produce the `cancelled` outcome. Alternatives considered:
`expo-linking` alone (no new dependency, but no cancel signal, and the user leaves the app);
`expo-auth-session` (builds and exchanges OAuth requests itself, which Supabase Auth already does
under ADR-002, and brings further packages with it); Google's native Android sign-in SDK (already
rejected in `research.md`).

**Decision**: Add `expo-web-browser`, at the version bundled with the project's Expo SDK, as the
one new runtime dependency for Google sign-in. Only `src/services/auth/authRepository.ts` imports
it. It opens the URL that `signInWithOAuth` returns and hands back the redirect result or the
cancellation; Supabase Auth still performs the entire token exchange. `expo-auth-session` is not
adopted.

**Consequences**: One more Expo native module in the app; it is installed when task T027 starts,
not by this ADR. `specs/architecture.md` (approved stack) and `research.md` (§Google sign-in) are
updated to match. This ADR does not decide the OAuth flow type (PKCE code exchange or implicit
tokens), the redirect path the browser session returns to, or any Supabase project configuration
— those stay with task T027 and `research.md`. Automated tests replace the module with a mock;
real browser behavior is verified on a device.

---

### ADR-020 — Jest (`jest-expo`) is the test runner; rendered-component tooling is deferred
**Status**: Accepted

**Context**: `specs/testing-strategy.md` left the test runner open ("Jest or Vitest … not
decided now") and named React Native Testing Library only conceptually. `jest` and `jest-expo`
were nevertheless already installed, configured in `package.json`, and running the existing
suites, with no recorded decision. `specs/001-authentication/plan.md` §Testing commits the feature
to component/integration tests; T025/T026 are the first such files. The existing setup runs unit
tests and module mocks, but has no supported way to render a screen, find an element by its text,
or press it. Alternatives considered: Vitest (no Expo-maintained React Native preset);
`react-test-renderer` used directly (present only as a `jest-expo` dependency, deprecated by
React, and ties tests to the component tree); adding React Native Testing Library immediately
(not yet needed — the outcomes T025/T026 name can be checked at the repository, hook and
route-guard level).

**Decision**: (1) Jest with the `jest-expo` preset is the test runner — this records the tooling
already in the repository; Vitest is not used. (2) React Native Testing Library remains the
intended library for rendered component tests, but it is not installed now: it is added when the
first task needs a rendered screen to verify its acceptance criteria, and its version is chosen
then. (3) T025/T026 use the existing Jest mocks wherever their acceptance criteria can be verified
that way. (4) Mocked tests do not replace verification against a real backend: every task that
requires a real or staging Supabase project (T015, T042, T060, T079) still requires it.
(5) End-to-end tooling (Maestro) stays undecided.

**Consequences**: No dependency is added by this ADR. `specs/testing-strategy.md` §Tooling is
updated to match. Until React Native Testing Library is installed, no test renders a screen, so
the rendered-screen coverage that `plan.md` §Testing lists (for example the Welcome screen and
its Google sign-in button) is still owed and must be supplied by the task that first needs it. No
visual snapshot tests are introduced (Constitution Principle VII).

---

### ADR-021 — Secure PKCE (S256) for Supabase Auth, with `expo-crypto` as the cryptographic provider
**Status**: Superseded by ADR-029

**Context**: Google sign-in exchanges an authorization code (`research.md` §Google sign-in), which
in `@supabase/supabase-js` is the PKCE flow. The installed auth library chooses the PKCE method
from what the runtime offers and has no option to force it. With no global `crypto` it builds the
code verifier from `Math.random()` and sends a `plain` challenge. With `crypto` but no
`crypto.subtle` it still sends `plain`. Only with `crypto.getRandomValues`, `crypto.subtle.digest`
and `TextEncoder` all present does it produce a securely random verifier and an S256 challenge. No
package installed in this project provides a global `crypto` to the native runtime (inferred from
the installed packages; to be confirmed on a device). Alternatives considered: accepting `plain`
(rejected — a weak verifier and challenge on an authentication path);
`expo-standard-web-crypto` (random values only, no digest, and it needs `expo-crypto` anyway);
`react-native-quick-crypto` (a complete WebCrypto, far larger than this need); a hand-written
SHA-256 (no dependency, but home-made cryptography).

**Decision**: (1) PKCE with the S256 challenge method and a securely random verifier is required
for every Supabase Auth flow that uses a code exchange. The flow type is set once, client-wide
(`flowType: 'pkce'`). (2) Add `expo-crypto`, at the version bundled with the project's Expo SDK,
as the native cryptographic provider. Only `src/services/auth/supabaseClient.ts` imports it, and
only to supply the two functions the auth library needs where the runtime lacks them:
`crypto.getRandomValues` and `crypto.subtle.digest`. (3) Fail closed — there is never a silent
fallback to `plain` or to a non-cryptographic verifier. If `crypto.getRandomValues`,
`crypto.subtle.digest` or `TextEncoder` is unavailable when the client is created, the client
module fails instead of continuing. `signInWithGoogle()` additionally checks that the
authorization URL it is about to open declares `code_challenge_method=s256`; otherwise it does not
open the browser and fails. (4) The adapter is deliberately partial. It is not a WebCrypto
implementation and must not be treated or advertised as one.

**Consequences**: One more Expo native module in the app; it is installed when task T027 starts,
not by this ADR. `specs/architecture.md`, `research.md`, `contracts/auth-service.md` and
`tasks.md` (T027, T041) are updated to match.
*Partial adapter*: `crypto.subtle` exposes `digest` only. Code that detects `crypto.subtle` and
then calls anything else will fail at that call — for example the auth library's `getClaims()`,
which verifies tokens locally with `importKey`/`verify`. No such API may be used unless the
adapter is extended under a new decision.
*Same device*: because PKCE is client-wide, email-confirmation and password-reset links also
return a code, and the verifier is stored on the device that started the flow. A link opened on a
different device cannot complete there.
*Validation*: automated tests check the declared challenge method, the challenge value, and the
source of the verifier against the real auth library, with no network and no real project.
Runtime compatibility is checked on a development build by confirming that the required functions
exist and that the declared method is `s256` — never by logging a verifier, a code or a token.
If a device shows that S256 cannot be produced, T027 is blocked; the requirement is not weakened.

---

### ADR-022 — Local-first storage and synchronization (spec 004)
**Status**: Superseded by ADR-029

**Context**: The app was online-only (ADR-004). Users need Persons and Occasions to work without
a connection after a successful online sign-in and initialization, with changes saved locally at
once and synchronized automatically. The lost-response gap recorded under ADR-004 (a saved
record reported as a network error, retried into a duplicate) must be closed. Constitution IX
allows this only through an approved spec (spec 004-offline-first).

**Decision**:
- **Local store**: one on-device database per account (ADR-023); the UI reads only the local
  store through the existing repositories; TanStack Query keeps the query/mutation lifecycle.
- **Durable outbox**: every add/edit/archive is one local transaction that updates the record and
  appends an operation. Creates carry all fields; **edits carry only the fields that edit
  changed**; archives carry none. The local record is always the last server-confirmed copy with
  all queued operations applied in order (rebuilt in every transaction).
- **Sync**: **foreground only** (app open, return to foreground, after a save, retry timer while
  open); no background synchronization. Per-record order (FIFO), one request in flight,
  temporary failures retried with backoff and no attempt limit; only unclassifiable failures may
  become blocked after repeated attempts. Nothing is ever discarded without the user's
  confirmation.
- **Idempotency**: client-generated record ids, a per-operation `last_op_id` written on the row,
  and a server-incremented `version` (migration 0008) make every retry produce one effect.
- **Conflicts (D1, single active device per account)**: a change based on an outdated server
  version is rejected by a version guard and blocked until the user chooses **Keep mine** or
  **Use saved version**; both re-read the server version first. **Keep mine** applies only the
  fields whose net local value differs from the last server-confirmed value — a field changed and
  changed back is excluded — on top of the re-read version; the local value wins on a same-field
  collision; the write stays version-guarded and the choice is repeatable; later queued edits
  keep only their own fields; an archive conflict re-sends the archive. **Use saved version**
  discards the record's queued changes and shows the re-read server values. A newer server
  version is never overwritten with stale data. No automatic or field-level merge UI.
- **User sign-out (D2)**: counts all unsynchronized changes (pending, in progress, blocked); with
  any, offers Sync now / Cancel / Delete and sign out (second confirmation); after Sync now it
  proceeds only if every change is confirmed, otherwise asks again with the remaining count.
  Removal of an account's local data (sign-out, confirmed account deletion) is protected by a
  durable removal marker and completed on next start if interrupted.
- **Session lock (D3)**: a session the server rejects — at app open or during sync — pauses
  synchronization and locks the account's local data behind sign-in as the same account; it never
  deletes local data or unsynchronized changes and is never treated as a user sign-out. After a
  restart, Welcome shows a generic notice that saved data exists on the device, without any
  account identity, account count or record content. A different account only opens its own
  store.
- **No app-imposed offline-duration limit** (D5), subject to session security and server
  authorization.

**Consequences**: Persons and Occasions work offline with exactly-once server effects and no
silent data loss. Accepted limitations: foreground-only sync (changes wait until the next open);
one active device per account (conflicts are resolved by the user); OS-level data protection only
(ADR-024). Open item **RB-1** — the lifecycle of a locked store whose account was deleted on the
server (including an interruption between confirmed account deletion and the removal marker) is
deferred and **blocks the final release** until decided and tested. Multi-device merging,
background sync and new synchronized entities each need their own approved spec.

---

### ADR-023 — `expo-sqlite` for the local store
**Status**: Accepted.
Amended by ADR-029: one database per device (`nuqta.db`), not one per account.

**Decision**: `expo-sqlite` `~57.0.4` (the SDK 57 bundled version) is the local store of
offline-first entities (ADR-022), one database file per account.

**Consequences**: Compatibility is unverified until the install (spec 004 task T005) and the
`node:sqlite` test spike (task T004).

---

### ADR-024 — Local data protection at rest
**Status**: Accepted.
Amended by ADR-029: there is no session storage; the Drive backup is the one way the data leaves.

**Decision**: OS-level protection (app sandbox + device file-based encryption); the local
database is excluded from cloud backup and device transfer; release builds are verified
non-debuggable; no app-level database encryption or new encryption dependency in this release.

**Consequences**: Session storage (AsyncStorage) is unchanged; its limitations are documented
separately in `specs/security.md`.

---

### ADR-025 — Durable account-deletion record for recoverable deletion outcomes (spec 004)
**Status**: Superseded by ADR-029

**Context**: With local-first data (ADR-022) a deletion started on this device can be
interrupted: the server may delete the account while the app loses the answer, the app may be
killed, or the session may expire before the app is online again. Today the client maps a lost
connection to `network` and any `401` to `invalid_session`, and `delete-account` answers `401`
both for a bad token and for a user that no longer exists — so the client could neither prove a
deletion nor safely remove the account's local data. User decision 2026-10-28: deletion needs a
connection; only a server-confirmed deletion counts; then all local data (including
unsynchronized changes, not uploaded) is deleted crash-safely; an uncertain outcome is never
treated as success and keeps the data locked until reconciled.

**Decision**:
- **Server record** `public.account_deletions (request_id uuid pk, user_id uuid null references
  auth.users on delete set null, verifier_hash text not null, requested_at, completed_at)`, RLS on
  with no policies and no client privileges (migration 0009). The FK nulls `user_id` in the same
  transaction that deletes the user, so "account gone" is recorded atomically; status is derived
  from it (`null` → completed, else not completed). No personal data is stored.
- **Protocol** on the existing `delete-account` Edge Function: `delete` (user JWT validated by the
  auth server; row bound to that caller; `insert … on conflict do nothing`; foreign or completed
  `request_id` → `409`; idempotent) and `status` (anon key, no session; requires the secret whose
  SHA-256 is the stored verifier; wrong secret or unknown id → the same `unknown`).
- **Client**: before the request it records `request_id`, a 32-byte secret and the start time in
  the account's local store, adds the account to `nuqta.lockedStores`, and stops sync. Only `200`
  or `completed` mean deleted → removal sequence with the removal marker. Only `not_completed`
  means not deleted → data unlocked unchanged. **Amended 2026-11-02 (user decision)**: an ordinary
  same-account sign-in never clears `deletion_pending` or resumes its queue; `not_completed` is withheld
  (`unknown`) while a `delete` attempt may still be running. Timeout,
  network error, `401`, invalid credentials, `5xx`, `409`, `unknown` or an outage keep the store
  locked; the outcome is checked again on app open, foreground and Retry while online.
- `request_id`, secret and verifier come from `expo-crypto` (already installed).

**Consequences**: Deletions started on this device are always recoverable and never unlock or
lose data on an uncertain outcome. The `delete-account` request gains a body (no backward
compatibility: the app is unreleased, DEV data is development-only). One table, one migration,
one changed function — no new endpoint. **Not solved**: an account deleted elsewhere (another
device, support) leaves no request on this device; it stays a locked store (RB-1b, open,
blocks the final release). Record retention (RET-1) is open; purging later cannot cause wrong
deletions, because a missing record is never treated as proof.

---

### ADR-026 — Local-first usage with sync gating (spec 004)
**Status**: Superseded by ADR-029

**Context**: ADR-022/ADR-025 locked an account's local data on a rejected session and on an
uncertain deletion, and removed all local data after a confirmed deletion. User decision
2026-10-29: keep the offline experience usable wherever possible and gate only what is unsafe —
synchronization and anything that could tie local data to another account.

**Decision**:
- **Local access and sync permission are separate.** The current local account
  (`nuqta.activeLocalAccount`) is opened without needing a valid session; its data stays fully
  readable and writable in every sync state.
- **Sync gate**: sync runs only for the current local account, only while the server accepts that
  account's own session, and only if the store has no pause reason. Pause reasons:
  `auth_required` (expired/rejected session — cleared when the same account signs in again),
  `deletion_pending` (this device's deletion outcome uncertain), `account_deleted` (confirmed;
  permanent). A `401`, an expired session, a network error or a server error is never proof of
  deletion and never locks local data.
- **Confirmed deletion** (ADR-025 `200` or status `completed`): sync for that account stops for
  good and its queue is never sent to any account; the user is told the account no longer exists
  and its data is still on this device, and chooses Keep (local-only) or Remove (second
  confirmation; removal-marker sequence; affects no other account; not presented as proof of the
  server deletion).
- **No reassignment**: another account signing in makes the previous store inactive
  (`nuqta.lockedStores`); it opens again only after its own account signs in. Local data or an old
  queue is never moved to, shown under or sent with another account — no account-reassignment
  mechanism exists in this release.
- Continued local use never implies that the remote account is valid or reachable; the UI says so.

**Consequences**: Offline work never stops because of auth or connectivity. Accepted trade-off:
after a revoked session or a deletion, whoever holds the unlocked phone can still use the current
local account's data (device lock is the protection). Adds a third narrowly scoped AsyncStorage
key, `nuqta.activeLocalAccount` (user id only, never rendered). Supersedes the 2026-10-28
"Persons and Occasions are never usable without an account" rule for a deleted account's kept
data (local-only). Open: RB-1b (data of an account deleted elsewhere stays usable with sync paused
indefinitely; removable only by user sign-out — release-blocking until confirmed) and OQ-2 (kept
data of a deleted account after another account signs in cannot be reopened or removed).

**Amendment (user decisions, 2026-10-29)**:
- **Signing in with a different account** never deletes the previous account's local data and
  never requires a keep/remove decision first; the previous store becomes inactive and the new
  account never sees, syncs or inherits its data or queue. A separate, explicit action
  **"Remove saved data from another account"** on the current account's screen lists the inactive
  stores, identified without revealing identity or content (label = the date the data became
  inactive), and removes the selected one after a confirmation that warns its unsynchronized
  changes are lost. Removal runs the crash-safe removal-marker sequence scoped to that store only;
  it never touches the current local account's store, session or `nuqta.activeLocalAccount`.
  Resolves OQ-2 at planning level (a deleted account's kept data that became inactive is removed
  the same way).
- To label entries, `nuqta.lockedStores` entries become `{ userId, inactiveSince }` (epoch ms);
  still no record data, payloads or tokens, never rendered except the date. No new key.
- **Local-access trade-off accepted**: a rejected session or a deleted remote account does not
  lock the current local account's data; anyone who can open the app on an unlocked device can use
  it. The device lock screen is the accepted primary protection — not a complete protection (a
  device without a lock screen, or an unlocked device in someone else's hands, exposes the data).
  No app-level local authentication prompt or store lock is added. Accepted at planning level, not
  a verified control.
- **Invariant (user directive, final review 2026-10-29)**: local data is never locked by being
  offline, an expired/rejected session, uncertain account status or a confirmed remote deletion;
  only synchronization pauses. **D2 sign-out aligned**: with unsynchronized changes it also offers
  "Sign out and keep on this device" (store becomes inactive; removable later via the explicit
  action above). *(The "with none, sign-out removes the data" rule is superseded by the final
  planning decisions below.)*
- **Open implementation requirement IR-1**: `nuqta.lockedStores` and `nuqta.activeLocalAccount`
  are the only index of store files; if lost, the files stay untouched and reappear when their
  account signs in, but cannot be listed or removed meanwhile. *(Approach decided below.)*

**Final planning decisions (user, 2026-10-29)** — planning approval only; nothing implemented or
runtime-verified:
- **Sign out and keep on this device** approved. It deactivates and isolates the account's store
  without deleting its data or pending changes; those changes are never synchronized under another
  account. Local-data deletion is always an explicit, user-confirmed choice — a sign-out alone never
  deletes local data. With zero unsynchronized changes the sign-out dialog offers Cancel, Sign out
  and keep on this device, or Remove from this device and sign out (the explicit choice is the
  confirmation); with unsynchronized changes deletion additionally needs the second confirmation.
  Local availability (the store opens on this device) stays separate from remote authorization
  (the server accepts the session).
- **IR-1 approach**: `expo-file-system` selected as the proposed way to discover Nuqta database
  files when the AsyncStorage index is missing or corrupt. Safety requirements: discover only names
  matching `nuqta-<uuid>.db`; never infer ownership from a file name; never automatically open,
  sync, reassign or delete a discovered file; preserve unknown or ambiguous files until ownership
  and safe handling are established; recovery never exposes one account's data to another; recovery
  and any later cleanup are crash-safe and repeatable. Ownership is established only when that
  account signs in and `openAccountStore` confirms `meta.owner_user_id`. Algorithm: data-model §3.
  Not a proof of API compatibility or runtime correctness; adding the direct dependency stays a
  gated task (T068).
- **Inactive-store management**: the explicit removal action stays inside the authenticated app
  (account screen), not on Welcome. `nuqta.lockedStores` entry format `{ userId, inactiveSince }`
  approved, subject to implementation tests for migration, corruption and recovery; not
  runtime-verified.
- **Release gate**: RB-1b stays a release blocker until A12 #9 and quickstart F15 pass; RET-1 stays
  open, not release-blocking.
- **Invariant restated**: local data stays usable offline, after session expiry or rejection, with
  uncertain account status, and after a confirmed remote deletion; only synchronization pauses. No
  local-store lock and no automatic local-data deletion in these cases.

### ADR-027 — Local store safety: schema detection before open, file-level removal (spec 007)
**Status**: Accepted (text approved by the user 2026-12-03; applied by 007 T001-007). **Extends**:
ADR-022, ADR-023, ADR-026.
Amended by ADR-029: it guards the one device database.

**Decision**: the schema version is read from the database files before
any store is opened (WAL-aware, no write; WAL frames read by SQLite's documented recovery rules,
stopping at the first invalid frame); any state that cannot be classified safely (any rollback
journal, an unverifiable WAL header, or a case where the parser and real SQLite disagree) is
unreadable, never "absent"; a store newer
than the app is never written, migrated,
rebuilt or deleted automatically (update-required state); every removal of local data deletes
the database file and its `-wal`/`-shm`/`-journal` at file level under the existing removal
marker, without opening the database.

**Consequences**: older (004) builds have no guard; downgrade over an upgraded store is
unsupported (accepted limitation, spec FR-025j).

### ADR-028 — Transactions are synchronized offline-first (specs 005 + 006)
**Status**: Superseded by ADR-029

**Decision**: Transactions use the per-account local store, the single outbox and the foreground
sync engine of ADR-022, unchanged in scope (one active device, foreground only, Supabase
PostgREST under RLS). Server `transactions` carries `version` + `last_op_id` like persons and
occasions; "delete" is a one-way archive (`archived_at`). References are owner-checked by
composite foreign keys `(person_id|occasion_id, user_id)`, `NO ACTION`, so account deletion
still cascades. A transaction change is sent only after the person and occasion it will
reference (its effective references) are confirmed; waiting is not failing and costs no attempt.

**Local store** (spec 005, released together with 006): the outbox is rebuilt once (1 → 2) in one
transaction that preserves every queued change and the sequence high-water mark.

**Consequences**: Full pull is paged by id and each table ends
only on an empty page (independent of the server's `max_rows`).

---

### ADR-029 — Local-first on one device, with an optional Google Drive backup
**Status**: Accepted. Supersedes ADR-002, ADR-003, ADR-018, ADR-019, ADR-021, ADR-022, ADR-025,
ADR-026 and ADR-028; amends ADR-005, ADR-023, ADR-024 and ADR-027. Recorded after the fact (audit
2027-01-01) from constitution 2.0.0 to 2.2.0 and PR #39.

**Context**: The app kept each account's data in Supabase, with sign-in and an offline sync engine.
A Drive backup study and trial (2026-12-11, `spike/drive-backup`) replaced that.

**Decision**:
- No server, no account and no sign-in. Supabase and server sync are removed.
- One SQLite database per device (`nuqta.db`) is the source of truth. A notebook kept by the
  account-based build is copied into it once.
- Backup is optional: linking a Google account saves full copies to a visible `Nuqta` folder in the
  user's Drive, with the `drive.file` scope (plus `userinfo.email` and `userinfo.profile`). The app
  keeps the last 3, and also backs up when the user leaves it after a change, at most every 15
  minutes.
- A backup can be restored or merged. A merge keeps, per record, the one with the newest
  `updated_at`.
- The app adds no encryption of its own to the database or the backups.

**Consequences**: The app works with no connection and no account. There is no live sync between
devices. Whoever can open the user's Google account can read the backups.

---

### ADR-030 — Sentry for error reports only
**Status**: Accepted. Recorded after the fact (audit 2027-01-01) from PR #66, PR #151, PR #204 and
`src/services/diagnostics/sentry.ts`.

**Context**: A crash on someone's phone is otherwise invisible. The app holds names, phone numbers,
notes and money about people who never agreed to be in it.

**Decision**:
- `@sentry/react-native`, stored in Sentry's EU region.
- Errors only: no tracing, profiling, session replay, logs or `setUser`; `sendDefaultPii` is off.
- No record contents in a report. Errors carry codes; messages are redacted for phones, emails and
  long numbers; breadcrumbs lose their data; taps are not recorded at all, because their text is
  often a name, a note or an amount.
- Phones are counted by a one-way hash of the Android ID (`modules/device-id`).
- Debug builds and Nuqta Dev send nothing.

**Consequences**: Crashes can be fixed, without a trail of what the user tapped. No pattern can
recognise a name, so record contents must never be put in an error. Native crash reports do not pass
`beforeSend`. The privacy policy in the app must say what is sent.

---

### ADR-031 — Solar Icons behind one `Icon` component
**Status**: Accepted. Recorded after the fact (audit 2027-01-01) from spec 009
(`specs/009-solar-icons/research.md` holds the reasons and the rejected options).

**Context**: The owner asked to replace Lucide with Solar Icons, Broken style.

**Decision**: `@solar-icons/react-native` is the only icon package. `src/components/Icon.tsx` is the
only file that imports it, one icon per subpath, never a barrel (ESLint enforces it). Broken is the
default; Bold marks the active tab. The app credits the set (CC BY 4.0).

**Consequences**: One file maps every icon name. Removing the Lucide barrel made the bundle about a
quarter smaller (spec 009 tasks, T022).

---

### ADR-032 — Local notifications only, with no push server
**Status**: Accepted. Recorded after the fact (audit 2027-01-01) from PR #131 and
`src/services/notifications/`.

**Context**: A new version was only seen on the Home card, and nothing reminded the user that
changes had gone without a backup.

**Decision**:
- Two notifications, both made on the phone with `expo-notifications`: a new APK is available, and a
  backup reminder at 20:00, every 7 days while there are changes Drive does not have. With no Google
  account linked: every 7 days for the first 3, then every 30 days (owner, 2027-01-02).
- `expo-background-task` checks GitHub Releases about once a day for a new APK.
- One switch in Settings, off until the user turns it on.
- No push notifications and no server (constitution Principle IX keeps push out of scope).

**Consequences**: Android decides when the daily check runs, so the notice can come late or only
when the app is next opened. Eight reminders are booked ahead, which covers about two months (six
with no account linked), and booked again after a backup, a restore or an account change. Each has its
own id, and Android runs none of our code when one comes with the app closed, so two can be on screen
until the next daily check or opening. The owner accepts that until the next APK (spec 020, KI-001).

---

### ADR-033 — Deleting a person deletes their transactions
**Status**: Accepted. Supersedes ADR-012. Recorded after the fact (audit 2027-01-01) from PR #68 and
`src/services/persons/personsRepository.ts`.

**Context**: Deleting a person asked whether to delete them alone or with their transactions.

**Decision**: A person is always deleted for good, together with their transactions. The sheet says
how many go with them. Each deleted record leaves only a marker, so a backup merge cannot bring it
back.

**Consequences**: There is no undo in the app, and the balances and occasion totals that included
those transactions change.
