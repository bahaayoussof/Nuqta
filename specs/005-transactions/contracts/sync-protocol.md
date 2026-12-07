# Contract: Local Store — changes for Transactions (005)

File name kept from the pre-split 005 for traceability; after the split it covers the local store
and the hold rule only (no sync protocol change in 005).

Delta to [004 sync-protocol](../../004-offline-first/contracts/sync-protocol.md). Sections not
listed are unchanged. **Split 2026-12-03**: local files / detection / removal moved to
[007 store-api](../../007-store-safety/contracts/store-api.md); everything about sending, pulling,
outcomes and discard moved to [006 sync-protocol](../../006-transactions-sync/contracts/sync-protocol.md).

## Local store API (`accountStore.ts`) — changes

| Member | Change |
|---|---|
| `Entity` | `'person' \| 'occasion' \| 'transaction'` |
| `nextOps(now)` / `nextAttemptAt(now)` | + hold predicate `o.entity <> 'transaction'` (FR-018h) — replaced in 006 by the waiting predicate |
| `balances()` (new) | Reads active rows `(person_id, direction, amount_minor)` — no SQL `sum()`; returns `Map<personId, {balanceMinor: bigint, status}>` via `deriveBalance` (`BigInt` accumulation, research R9) |
| `occasionCounts()` (new) | `Map<occasionId, n>` over active transactions |
| `listTransactions()` | via `list('transaction')` (active only) |

`runMigrations(db, steps)`: a step is `string | ((tx: Db) => Promise<void>)`; same single exclusive
transaction per step, same `upgrade_failed` mapping.

## `remote.ts` — typing only

`TABLES` keyed by `Exclude<Entity, 'transaction'>` (persons, occasions); `sendOp` (and any helper
indexing `TABLES` by an `Entity`) throws on `op.entity === 'transaction'` — unreachable under the hold
rule; `pullAll` unchanged. No request for `transactions` exists before 006, whose T030 removes both.
