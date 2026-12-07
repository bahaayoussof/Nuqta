# Quickstart / Validation: Transactions (005)

How to prove the feature works. Steps marked **[GATED]** need a separate explicit user approval
(DEV database, live tests, builds, device). Nothing here installs dependencies.

**Split 2026-12-03**: detection/removal rows and D3, D4, D7 moved to
[007 quickstart](../007-store-safety/quickstart.md); sync rows, live DEV and D2 moved to
[006 quickstart](../006-transactions-sync/quickstart.md). No DEV step in 005 (no server change).

## Prerequisites

- Node 22.18 (built-in `node:sqlite`), `npm ci` already done; Expo SDK 57 project as on `master`.
- No new dependency: `expo-sqlite`, `expo-file-system`, `expo-crypto` are already direct deps.

## 1. Automated (no network)

**Status: planned — none of the tests below has been written or run yet.** Every "Proves" column
states what a test must show once it exists and passes; nothing here is evidence yet.

```text
npm run typecheck          # baseline: only src/dev/DesignSystemPreview.tsx:139
npm run lint
npm test                   # all suites; baseline B007 (recorded by 007 T063-007) must still pass
```

| Area | Tests (new unless noted) | Proves |
|---|---|---|
| Money | `tests/unit/lib/money.test.ts` (+`parseAmount`, `formatAmount(bigint)`), `balance.test.ts` (existing + `BigInt` cases) | FR-002, SC-003: `0.01`/`10,000,000.00` ok; `0`, `-5`, `0.001`, `10,000,000.01` rejected; Arabic digits/separators; SC-003's 10 000 × max exact (`10¹³`); **beyond 2⁵³**: a generator of 9 007 200 × `RECEIVED 10⁹` → `9 007 200 000 000 000n` exactly (a `number` accumulator would not be); near-cancel: that total received and the same total − 1 paid → `1n`, status `positive`; equal → `0n`, `settled`; `formatAmount(9007199254740993n)` → `90,071,992,547,409.93` (en) and the same digits with the ar group separator; `formatAmount(number)` results unchanged vs 004 |
| Amount bound (local) | `tests/unit/local/migrations.test.ts` (migration 2) | local CHECK: insert `0`, `1000000001`, `1.5`, `'abc'` and `'5x'` (non-numeric text) → constraint error (note: text `'5'` is coerced to integer 5 by SQLite's integer affinity and is accepted, so it is not a negative case), nothing written; `1` and `1000000000` accepted; `balances()` issues no `sum(` (SQL captured by the test adapter) and returns `bigint` |
| BigInt safety (U13) | `balance.test.ts`, `money.test.ts`, `tests/unit/persons/*` (existing, updated) | `deriveBalance` returns `typeof balanceMinor === 'bigint'` for every input incl. empty (`0n`); `formatAmount` with a `bigint` above 2⁵³ produces the exact digits (would differ if any `Number` conversion happened); `PersonRow`/`BalanceSummary`/chip status derive from `bigint` comparisons; `JSON.stringify` of one balances entry (`map.get(id)`) throws on the `bigint` (a bare `Map` serializes to `{}` and does not throw) (documents that serialization is impossible, so none may be added); persons list/details render unchanged for small values |
| Upgrade | `tests/unit/local/migrations.test.ts` (extended), `tests/integration/sync/upgrade-004.test.ts` | FR-025a–e/SC-007 on the realistic 004 fixture: identical queue rows/order, `sqlite_sequence` ≥ old, index + constraints present, other tables byte-equal by content, forced failure → version 1 + unchanged, child-process SIGKILL → unchanged, then engine sends preserved ops once in original order |
| Hold rule | `tests/unit/local/holdRule.test.ts` | FR-018h/SC-014: transaction ops never returned or timed by `nextOps`/`nextAttemptAt`, stay `pending` with 0 attempts, counted by `countQueuedOps`; persons/occasions sync as in 004; 0 requests for `transactions`; `pullAll` reads persons and occasions only |
| Local counts and badge | `tests/integration/transactions/sync-visibility.test.ts` | FR-023l: held transaction changes in the unsynchronized counts (sign-out, account switch, deletion) and the "not synced yet" badge on rows and details |
| Normal delete | `tests/integration/transactions/delete.test.ts` | SC-010(a): archive only, one op, excluded everywhere (reaching the server: 006) |
| Repository/hooks | `tests/unit/transactions/*`, `tests/integration/transactions/crud.test.ts` | CRUD, validation, search/filter, ordering, invalidation of persons/occasions; archived references (US4 #3): record with archived person → refused; edit amount of a txn whose person/occasion is archived → saved, op payload has no `person_id`/`occasion_id`; edit selecting a different archived person/occasion → refused, values kept; occasion → `null` allowed; newly selected person archived while the form is open → refused |
| Isolation | `local-access-boundary.test.ts` (existing, + transactions) | SC-005 locally |
| Local removal (FR-026) | `sign-out.test.ts`, `account-switch.test.ts`, `inactive-removal.test.ts` (existing, + transactions; task T081) | keep keeps transactions and held changes; remove / inactive removal delete them with the store; counts before removal include them; switch isolates and restores them |
| Copy | `tests/unit/sync/i18nParity.test.ts` (extended to `transactions`) | ar/en parity, `{{n}}` only |

## 2. Live DEV

None in 005 (moved to 006).

## 3. Device **[GATED]** — reference phone (OnePlus NE2215, Android 15, release build)

| # | Scenario | Pass |
|---|---|---|
| D1 | Install the **previous release** (007; 004 only if 007 never shipped), sign in a disposable account, create persons/occasions, leave queued changes (airplane mode), then install the 005 build over it | Upgrade succeeds; every record and queued change preserved; persons/occasions queue syncs in order; transactions usable locally, their changes held (FR-018h) |
| D5 | 2 000 transactions (seeded through the app's own store on a disposable account); plus 3 timed record flows (open form → amount → person → save) for an existing person, one online and two offline | List opens and search updates < 1 s; Persons list keeps 004 SC-002 (SC-004); Persons balances render (confirms Hermes `BigInt` on the release build); each timed record flow < 20 s, stopwatch values recorded (SC-001) |
| D6 | ar-RTL + en-LTR, light + dark: Transactions list, filter sheet, record/edit, details, Person Details, Occasion Details (Needs Attention dialogs: 006 D6-006; update-required: 007 D6-007) | DESIGN.md §54 (SC-008) |
| D8 | **Mandatory pre-release, [GATED]** (U13) — Hermes `BigInt` on device: on the reference phone, a dev build (Hermes, same engine as release) evaluates the U13 cases through the dev-only harness `src/dev/hermesBigIntCheck.ts` shown by the route `src/app/dev/hermes-bigint.tsx` (deep link `nuqta://dev/hermes-bigint`; tasks T061/T073 in 005; added during 005 implementation, not now). An early gated probe right after T061 is allowed (tasks T073); the final run before release is still required: `deriveBalance` over a generator crossing 2⁵³, the near-cancel case, and `formatAmount(9007199254740993n)` in ar and en; then the release build renders Persons balances (D5) | Every value equals the Jest expectation digit for digit; no crash; release build shows balances. Feature cannot ship without D8 passing |

No real user store and no A/B store is used or modified; 004 A/B backups stay untouched.

## 4. Recovery procedures

- Upgrade failed → existing recovery screen; Retry re-runs the upgrade; rebuild only with 0 queued.
