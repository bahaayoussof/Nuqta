# Testing Strategy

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

## Tooling (conceptual, not locked in)

- React Native Testing Library — component/integration tests.
- Jest or Vitest — exact choice depends on final Expo/RN tooling compatibility once the project is
  initialized; not decided now.
- Maestro — for E2E, later, once core flows exist to test.

No test runner or E2E tool is being installed or configured by this document — this is a strategy
reference for when implementation begins.
