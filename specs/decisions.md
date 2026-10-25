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
**Status**: Accepted

**Context**: Need auth + a relational cloud database with per-user authorization, without standing
up custom backend infrastructure.

**Decision**: Use Supabase (Auth + Postgres + RLS) as the backend.

**Consequences**: Row Level Security becomes the primary authorization mechanism (Constitution
Principle IV); no custom server to maintain for MVP.

---

### ADR-003 — Google Drive is not the primary data store
**Status**: Accepted

**Context**: Google Drive was considered as a lightweight, no-backend persistence option.

**Decision**: Google Drive is not used as the primary data store; Supabase is.

**Consequences**: Requires backend setup (Supabase) but gives proper multi-device sync, querying,
and authorization instead of file-based storage hacks.

---

### ADR-004 — No custom SQLite/Supabase sync engine in MVP
**Status**: Accepted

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
reconciliation on retry). Not addressed in the MVP.

---

### ADR-005 — TanStack Query owns remote/server state
**Status**: Accepted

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

**Consequences**: More upfront component work, but full control over matching `files/design/DESIGN.md`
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
**Status**: Accepted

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
**Status**: Accepted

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
**Status**: Accepted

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
**Status**: Accepted — runtime compatibility still to be verified on a device (see Consequences)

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
