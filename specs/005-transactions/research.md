# Research: Transactions (005)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Every decision below was checked against the code on `master` @ `351278f` (Feature 004 merged at
`a5637c8`). File references are to that state. No dependency, server change, migration or device
action was made while writing this.

**Split 2026-12-03**: R1, R2, R11 and the detection part of R14 moved to
[007 research](../007-store-safety/research.md); R4–R8, the sync part of R10 and the race part of R14
moved to [006 research](../006-transactions-sync/research.md). IDs kept.

## Findings from the 004 code that drive the design

| # | Code today | Why it matters for 005 |
|---|---|---|
| F5 | `outbox.entity` has `check (entity in ('person','occasion'))` (`schema.ts:42`); SQLite cannot alter a CHECK | Table rebuild required (P4) |
| F15 | `personTransactions()` (`usePersons.ts:35`) returns `[]`; `occasionTransactionCount()` (`useOccasions.ts:33`) returns `0` | The FR-031 seams |
| F16 | `deriveBalance` (`src/lib/balance.ts`) is integer-only and already the single formula; `formatAmount` (`src/lib/money.ts`) never uses floats | Reused as is |
| F1–F4, F12–F14 | *(moved to 007)* | |
| F6–F11 | *(moved to 006)* | |

---

## R1, R2 — *(moved to 007)*

## R3 — Atomic queue-table rebuild (FR-025–025e, SC-007)

**Decision**: migration step 2 is a function step run by the existing `runMigrations` inside the
one `withExclusiveTransactionAsync` that also sets `PRAGMA user_version = 2`:

1. `CREATE TABLE transactions …` + indexes (data-model §2).
2. `CREATE TABLE outbox_v2` — identical columns, defaults, `NOT NULL`, `UNIQUE (op_id)`,
   `seq INTEGER PRIMARY KEY AUTOINCREMENT`, `kind`/`state` checks; `entity` check +`'transaction'`.
3. `INSERT INTO outbox_v2 (<all 11 columns>) SELECT <same> FROM outbox` (seq copied verbatim).
4. **Verify**: `count(outbox) = count(outbox_v2)` and both `EXCEPT` directions return 0 rows;
   otherwise throw (→ rollback).
5. **Numbering**: copy the old `sqlite_sequence` value for `outbox` onto `outbox_v2`
   (`DELETE … WHERE name='outbox_v2'; INSERT … SELECT 'outbox_v2', seq … WHERE name='outbox'`) so
   new ops get numbers above every number ever issued, including confirmed-and-deleted ones
   (FR-025b).
6. `DROP TABLE outbox` (drops its index and its `sqlite_sequence` row), `ALTER TABLE outbox_v2
   RENAME TO outbox` (SQLite renames the `sqlite_sequence` row), `CREATE INDEX
   outbox_entity_seq_idx ON outbox (entity_id, seq)`.
7. Verify `sqlite_sequence` for `outbox` ≥ pre-upgrade value; `PRAGMA user_version = 2`.

`runMigrations` gains one line: a step is `string | ((tx: Db) => Promise<void>)`. Any throw →
whole transaction rolled back → `LocalStoreError('upgrade_failed')` → existing recovery screen
(004 FR-031), retried on next open (FR-025d). The step runs only after 007's detection proves the version ≤ `SCHEMA_VERSION`. SQLite's WAL + `synchronous=FULL` make the commit
atomic under kill/power loss (FR-025e).

**Rationale**: SQLite's documented 12-step "generalized ALTER TABLE" pattern, minus steps not
needed here (no FKs, triggers or views reference `outbox`; `foreign_keys` pragma cannot change
inside a transaction and is not needed).

**Alternatives rejected**: drop the CHECK by `writable_schema` edit (unsupported, risky); a second
queue table for transactions (FR-018 forbids); store transactions under entity `'occasion'` (lies
to every reader).

## R4–R8 — *(moved to 006)*

## R-H — Hold rule until 006 (FR-018h)

**Decision**: one predicate `o.entity <> 'transaction'` AND-ed into `nextOps` and `nextAttemptAt`,
so a transaction op is never selected, never timed, never `markInFlight`-ed (0 attempts, never
blocked) and stays `pending` (counted as unsynchronized, FR-023l). `remote.ts` `TABLES` is typed
over persons and occasions only, so the type check passes and no request for `transactions` can be
built; `pullAll` keeps reading persons and occasions. 006 replaces the predicate with the waiting
predicate (006 research R4). Marked with a `ponytail:` comment naming 006 as the upgrade path.

**Why**: without it, the 004 engine would select transaction ops and look up a missing
`TABLES['transaction']`, blocking them in Needs Attention; the server table does not exist before
006's migration 0010.

## R9 — Money, balances, counts (FR-002, FR-011–014, SC-003)

- **Input parsing** (`src/lib/money.ts`, new `parseAmount(text) → number | error`): normalize
  Arabic-Indic (`٠–٩`) and Persian (`۰–۹`) digits, accept `.`, `,` (only as decimal when it is the
  last separator with ≤ 2 trailing digits — otherwise grouping) and `٫` as decimal, `٬`/`,` as
  grouping; regex `^\d+([.]\d{1,2})?$` after normalization; piastres =
  `int(major) * 100 + int(minor.padEnd(2,'0'))` on strings — no float. Range 1…1 000 000 000.
- **Balance — exact for any number of transactions** (no count limit assumed or introduced):
  - *Problem*: the spec enforces no transaction-count limit, so a total is unbounded. JS `number`
    is exact only up to 2⁵³ − 1 (≈ 9 × 10¹⁵ piastres ≈ 9 × 10⁶ transactions at the maximum
    amount). SQLite `sum()` over integers raises an "integer overflow" error beyond 2⁶³ − 1, and
    `total()` returns a float — neither may compute money.
  - *Per-row bound, enforced*: every stored amount is an integer 1…1 000 000 000 — server CHECK
    (data-model §1) and a new local CHECK `typeof(amount_minor) = 'integer' AND amount_minor
    BETWEEN 1 AND 1000000000` on the v2 `transactions` table (data-model §2). Each value read from
    SQLite is therefore an exact JS `number` (≤ 10⁹ < 2⁵³).
  - *No money aggregation in SQL*: `balances()` reads `SELECT person_id, direction, amount_minor …
    WHERE archived_at IS NULL` (rows, not sums) — no SQLite `sum()` overflow is possible.
  - *Exact accumulation*: `deriveBalance` accumulates in `BigInt` and returns `balanceMinor:
    bigint` (input type unchanged: per-item `amountMinor: number`, now `Iterable`). `BigInt` is
    arbitrary-precision, so the result is exact for any count. Status from the sign (`> 0n`, `< 0n`).
  - *Display*: `formatAmount` accepts `number | bigint`; major/minor split with `BigInt` `/` and `%`;
    the integer part is grouped by string from its decimal digits using the locale's group separator
    taken from `formatToParts` (the decimal separator is already obtained that way) — no
    `Intl.NumberFormat.format(bigint)` dependency, no float.
  - `deriveBalance` reuse is kept because its only change is the accumulator type; the formula and
    its single home are unchanged. Persons callers (`usePersons.ts`, `PersonRow`, `BalanceSummary`)
    take `bigint` (touch list in plan).
  - Counts (`occasionCounts`, chips) stay `count(*)` integers — not money; a count above 2⁵³ rows
    cannot exist on a device's storage.
  - *Approved (U13) safety rules*: storage stays integer piastres (`amount_minor`, never a
    balance); a balance is never converted with `Number(...)`, unary `+`, `parseInt` or `Math.*` —
    comparisons use `0n`, display goes only through `formatAmount`; a balance is never
    JSON-serialized (not stored, not in outbox payloads, `sync_log`, AsyncStorage or requests;
    there is no TanStack Query persister in the app, so query results are never serialized).
    `JSON.stringify` throws on `bigint`, so an accidental serialization fails loudly. Enforced by
    the `bigint` type on `balanceMinor` and by tests (quickstart §1).
  - *Unverified*: Hermes `BigInt` support (present since RN 0.70's Hermes; not yet run in this app).
    Jest runs on Node; mandatory gated device test D8 confirms it.
- **Occasion count**: `SELECT occasion_id, count(*) … WHERE archived_at IS NULL GROUP BY
  occasion_id`.
- Archived persons' transactions still count (FR-012): the aggregate does not join persons.

## R10 — Query keys and invalidation

**Decision**: `transactionsKeys.all = ['transactions']`. Every transaction mutation (005) and the
engine's `onChange` (`useSyncEngine.ts:20`, extended in 006) invalidate `transactions`, `persons` (balances) and
`occasions` (counts); `runSyncIssueAction` and cascade discard add `transactions`. Balances are a
`['transactions','balances']` query consumed by `usePersons`/`usePerson`; counts a
`['transactions','occasionCounts']` query consumed by `useOccasions`/`useOccasion`. Filter and
search state stays in screen `useState` (persons precedent), not Zustand.

## R11 — *(moved to 007)*

## R12 — UI composition (FR-027–031)

New shared components (DESIGN.md first, then code): `MoneyInput` (§14) and `TransactionRow`
(§15) — each built once. Everything else reused: `FormScreen`, `SegmentedControl`,
`FormSelector`, `OptionList` (person/occasion pickers), `DatePickerSheet`, `NotesCard`/notes
input, `SearchInput`, `FilterChips`, `BottomSheet`, `Dialog`, `Toast`, `EmptyState`, `Badge`,
`AppHeader`, `BottomNavigation`. Screens: `(tabs)/transactions.tsx`, `transaction/new.tsx`,
`transaction/[id]/index.tsx`, `transaction/[id]/edit.tsx`; tab moves from `comingSoonTabs` to
routed. Person Details gains the CTA + history; Occasion Details the list. Exact copy in
[contracts/ui-screens.md](contracts/ui-screens.md).

## R13 — Search performance (SC-004)

All active transactions (≤ 2 000 in the target) are one local query joined in memory with the
persons/occasions maps already cached by TanStack Query; search uses the existing
`normalizeForSearch`/`matchesSearch` (`src/features/persons/search.ts`) over pre-normalized
strings memoized per list. `FlatList` rendering (persons precedent). Measured on the reference
phone (SC-004), not assumed.

## R14 — Test strategy for realistic 004 stores (FR-025m tests, SC-007)

- **Fixture builder** `tests/helpers/store004Fixture.ts`: creates a real WAL file with
  `node:sqlite` using **migration 1 only** (the 004 schema, imported from `schema.ts`) and the 004
  store API to produce every state listed in spec FR-025m tests (active/archived/synced/pending/
  blocked records, queued create/update/archive in pending/in_flight/blocked with each error
  category, seq gaps from confirmed ops, paused store, deletion-pending store, sync log, cached
  profile). Never a real user or test-account device store.
- **Kill simulation**: a child Node process runs the upgrade on a copy of the fixture and
  `process.kill(process.pid, 'SIGKILL')` inside the migration function step after the rebuild
  statements; parent re-reads and asserts version 1 + identical content.
- WAL-only newer version, detection cases, file-level removal: *(moved to 007 research R14)*;
  discard vs send race: *(moved to 006 research R14)*.
