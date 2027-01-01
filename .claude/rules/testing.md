---
paths:
  - "tests/**/*"
  - "src/{lib,services,features,hooks}/**/*.{ts,tsx}"
---

# Testing

## Commands

- `npm run typecheck`, `npm run lint` and `npm test` are what CI runs, with `npm audit`.
- One file: `npx jest tests/unit/lib/money.test.ts`.
- MUST NOT say a check passed unless it ran in this session.

## What needs a test

- Mandatory (constitution Principle VII): money, balances, transaction direction, domain rules and
  validation. Important forms and save flows need an integration test.
- Recommended: the same for migrations, backup, restore and merge, which existing tests cover closely.
- Recommended: a bug fix comes with a test that fails without it.

## How

- Jest only picks up `tests/**/*.test.{ts,tsx}`: `tests/unit/` for logic and single components,
  `tests/integration/` for screens and repositories.
- Data tests run on real SQLite through `tests/helpers/localStoreHarness.ts` (`node:sqlite`). Don't
  mock the store when the harness can do it.
- Rendered tests use `react-test-renderer`. React Native Testing Library is not installed.
- Native modules are mocked in `tests/setup.ts` and `tests/mocks/`. Add a new module's mock there when
  many suites need it.
- MUST NOT add snapshot tests. Test what the user sees or what is saved, not internals.
