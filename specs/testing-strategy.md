# Testing Strategy

> **Partly out of date.** Constitution 2.0.0 removed Supabase, sign-in and server sync (ADR-029).
> Out of date below: sign-in, sync, fake Supabase backends, RLS and account-deletion tests. The
> current testing rules are in `.claude/rules/testing.md`.

## Unit tests (highest priority — Constitution Principle VII)

- Balance calculation (`total_received - total_paid` and edge cases: zero, all-received,
  all-paid).
- Transaction direction semantics (RECEIVED vs. PAID handling).
- Money helpers (minor-unit conversion, formatting boundaries, no floating-point drift).
- Validation schemas (Zod) — required fields, invariants from `specs/domain-model.md` (positive
  amount, valid direction, etc.).
- Other pure domain logic as it's introduced.

## Component / integration tests

- Important forms (add/edit transaction, add person, add occasion) — validation, submit,
  error states.
- Loading/error states for data-fetching screens.
- Mutations (create/edit/delete transaction, person, occasion) — including optimistic-update
  behavior if used.
- Important shared design-system component behavior where meaningful (e.g. `MoneyInput` parsing/
  formatting, `SegmentedControl` selection) — behavior, not pixels.

## E2E (later — after core features exist)

- sign in
- add person
- add occasion
- add transaction
- verify updated person balance
- verify dashboard update

## Explicitly avoided

- Brittle visual snapshot testing (pixel/style snapshots that break on unrelated styling tweaks).
- Testing implementation details (internal state, private functions) instead of observable
  behavior.
- Excessive coverage targets pursued without corresponding value — coverage is a signal, not a
  goal.

## Tooling (see ADR-020)

- Jest with the `jest-expo` preset — the test runner (decided; already installed). Vitest is not
  used.
- React Native Testing Library — intended for rendered component tests. Not installed yet: it is
  added, and its version chosen, when the first task needs a rendered screen to verify its
  acceptance criteria. Until then tests use Jest mocks at the repository, hook and route-guard
  level.
- Maestro — for E2E, later, once core flows exist to test; not decided.

Mocked tests do not replace verification against a real backend where a task requires it (for
example RLS isolation and the email deep-link checks).

## Offline-first local store and sync (spec 004)

- Local-store and sync-engine logic is written against a small database interface that
  `expo-sqlite` already satisfies; tests run it on an adapter over Node's built-in `node:sqlite`
  (real SQL and transactions, no new dependency). Whether `node:sqlite` loads under Jest is proven
  by a spike task first; fallbacks are listed in `specs/004-offline-first/research.md` R15.
- The fake Supabase backends (`tests/helpers/fake*Backend.ts`) add fault injection — network,
  timeout, rate limit, unauthorized, unknown errors, and "apply then drop the response" (lost
  response) — plus another-device updates and a request recorder, to test idempotency, ordering,
  conflicts and recovery without a real project.
- Crash and interruption cases are tested by stopping at every transaction or removal step and
  reopening the same database file.
- Account deletion (ADR-025): a fake `delete-account` (delete + status, lost response, expired
  session, deletion elsewhere) for mocked tests; the record's RLS, FK and status behavior are
  verified only against a real project with disposable test users (gated).
- The full mapping of acceptance criteria to tests is in `specs/004-offline-first/testing-plan.md`.
