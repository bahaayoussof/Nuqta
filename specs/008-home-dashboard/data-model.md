# Data Model: Home Dashboard (008)

No new stored data, no schema change, no migration, no new local-store table, no new sync entity. Everything below is computed in memory from the existing active-transactions list (research R1) and never persisted or serialized.

## Source (existing, unchanged)

`TransactionListItem` (`src/services/transactions/transactionsRepository.ts`), from `listActiveTransactions()`:

| Field | Used for |
|---|---|
| `id` | recent row key, details route |
| `direction` `'RECEIVED' \| 'PAID'` | totals, net, monthly sums, row |
| `amountMinor` (positive integer) | totals, net, monthly sums, row |
| `date` `YYYY-MM-DD` | monthly bucket, row, order (already sorted) |
| `personName`, `occasionTitle`, `syncState` | recent row display |

Already excludes archived (deleted) transactions; already sorted newest first.

## CashFlowSummary (derived)

| Field | Type | Rule |
|---|---|---|
| `receivedMinor` | `bigint` | Σ `amountMinor` where `direction = RECEIVED` |
| `paidMinor` | `bigint` | Σ `amountMinor` where `direction = PAID` |
| `netMinor` | `bigint` | `receivedMinor − paidMinor` |
| `direction` | `CashFlowDirection` | see below |

`CashFlowDirection` = `'userOwes' | 'owedToUser' | 'settled'` (own type; NOT the person-balance `BalanceStatus`):

| Condition | direction | Color role | Label (ar) | Amount shown |
|---|---|---|---|---|
| `netMinor > 0n` (received more) | `userOwes` | `paid` | `عليك في المناسبات` | `formatAmount(netMinor)`, no sign |
| `netMinor < 0n` (paid more) | `owedToUser` | `received` | `ليك في المناسبات` | `formatAmount(netMinor)` (absolute), no sign |
| `netMinor = 0n` (incl. no transactions) | `settled` | `neutral` | `ملكش فلوس في المناسبات` | none |

Validation: amounts are positive integers by the 005 schema; no new validation.

## MonthTotals (derived), 4 per Home view

| Field | Type | Rule |
|---|---|---|
| `year` | number | calendar year |
| `month` | number 1–12 | calendar month |
| `receivedMinor` | `bigint` | Σ received with `date` in that year-month |
| `paidMinor` | `bigint` | Σ paid with `date` in that year-month |

Order: oldest → newest, the last one = the month of `todayIso()` (device-local). Dates after the current month are not counted here (they still count in CashFlowSummary).

## RecentTransactions (derived)

The first 3 items of the source list (already in Transactions-tab order). 0–3 items.

## Person balance (existing, NOT used on Home)

`deriveBalance` / `BalanceStatus` / `personBalances()` (spec 005, DESIGN.md §16). Same arithmetic, per person, with §16 wording. Home neither imports nor displays it (spec Key Entities rule).

## State transitions

None. Read-only view; values change only when the source list is refetched after a write elsewhere.
