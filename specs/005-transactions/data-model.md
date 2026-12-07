# Data Model: Transactions (005)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

Extends [004 data-model](../004-offline-first/data-model.md). Only the differences are written
here; everything not mentioned (meta, sync_log, device state keys, removal marker, sync gating,
account deletion) is unchanged.

**Split 2026-12-03**: §1 (server table), the sync part of §4 and §5 (cascade discard) moved to
[006 data-model](../006-transactions-sync/data-model.md); "Schema version detection" moved to
[007 data-model](../007-store-safety/data-model.md).

## 1. Server — *(moved to 006)*

## 2. Local: schema version 2 (migration step 2, `src/services/local/schema.ts`)

```text
transactions (
  id text primary key,
  person_id text not null,
  occasion_id text null,
  direction text not null,            -- 'RECEIVED' | 'PAID'
  amount_minor integer not null       -- piastres; enforced per row (research R9):
    check (typeof(amount_minor) = 'integer' and amount_minor between 1 and 1000000000),
  transaction_date text not null,     -- 'YYYY-MM-DD'
  note text null,
  archived_at text null,              -- deleted (one-way)
  created_at text not null,
  updated_at text not null,
  server_version integer null,
  sync_state text not null default 'synced' check (sync_state in ('synced','pending','blocked')),
  server_snapshot text null
)
index transactions_person_idx   on transactions (person_id)   where archived_at is null
index transactions_occasion_idx on transactions (occasion_id) where archived_at is null
index transactions_order_idx    on transactions (transaction_date desc, created_at desc)

outbox (rebuilt — research R3)
  identical to v1 except: entity check in ('person','occasion','transaction')
  seq values, op ids, every column value, order, sqlite_sequence high-water mark preserved
  index outbox_entity_seq_idx (entity_id, seq) recreated
```

No local foreign keys: the projection (`rebase`) deletes a never-confirmed record when its last op
goes, and cascade discard (006) deletes records explicitly; integrity is enforced by the server and
the dependency rule (006).

Store entity map gains:

```text
transaction: { table: 'transactions',
               fields: ['person_id','occasion_id','direction','amount_minor','transaction_date','note'] }
```

`writeChange`, `rebase`, `list` work unchanged on it (generic by entity). Sync-side members
(`applyPull`, `confirm`, resolve actions, `locate`, `initialize`): 006.

**Hold rule** (FR-018h): `nextOps` / `nextAttemptAt` exclude `entity = 'transaction'` until 006.

### Schema version detection — *(moved to 007)*; `SCHEMA_VERSION = migrations.length` (constant from 007) = 2 after migration 2

### Upgrade 1 → 2 (FR-025–025e)

One exclusive transaction: create `transactions` + indexes → create `outbox_v2` → copy all rows
→ verify count + both-way `EXCEPT` empty → carry `sqlite_sequence` → drop `outbox` → rename →
recreate index → verify sequence ≥ old → `user_version = 2`. Any failure → rollback, version stays
1, `upgrade_failed` recovery screen, retried at next open. Nothing outside `outbox` and the new
table is touched (FR-025c).

## 3. Validation rules (device, FR-004; server enforcement: 006 FR-004s)

| Field | Rule | Error key (`transactions` ns) |
|---|---|---|
| direction | `RECEIVED` \| `PAID`, default `RECEIVED` | — (always set) |
| amount | text → piastres via `parseAmount`; 1 ≤ n ≤ 1 000 000 000; ≤ 2 decimals; digits ٠–٩/۰–۹ normalized; `.` `,` `٫` decimal | `validation.amountRequired`, `amountInvalid`, `amountTooSmall`, `amountTooLarge`, `amountDecimals` |
| person | required. **New value** (record, or edit where the saved `person_id` ≠ the stored one): must be an active own person at save (re-checked in repository). **Unchanged value** on edit: kept even if that person is archived — not re-validated, not sent (field-scoped edit) | `validation.personRequired`, `errors.personArchived` |
| occasion | optional. New value: active own occasion. Unchanged value on edit: kept even if archived. `null` (no occasion) always allowed | `errors.occasionArchived` |
| date | required; `YYYY-MM-DD`; default `todayIso()`; future allowed | — |
| note | trimmed; empty → null; ≤ 500 | `validation.noteTooLong` |

Archived references on edit (spec US4 #3, FR-007, FR-008): "changed" = the value being saved
differs from the transaction's current stored value (the same comparison `writeChange` uses to
build the field-scoped diff). Pickers never offer archived records; a newly selected record
archived elsewhere while the form is open is refused at save (spec Edge Cases) with the values
kept; the existing archived reference is shown with `form.archivedSuffix`.

Zod schema in `src/features/transactions/schemas.ts` (persons/occasions precedent).

## 4. State transitions

Transaction:  (none) --create--> active --edit*--> active --delete--> deleted (terminal)
              deleted: excluded from every list/search/balance/count; not editable; kept on server

Queued transaction changes: held (`pending`, never selected) until 006, which defines their sync
transitions.

## 5. Cascade discard — *(moved to 006)*

## 6. Derived values (never stored, ADR-008)

| Value | Source |
|---|---|
| Person balance | `deriveBalance(rows)` over the person's active transaction rows (archived person included), accumulated in `BigInt` → `balanceMinor: bigint`, exact for any number of transactions; no SQL `sum()` (research R9) |
| Status | `positive` / `negative` / `settled` from the sign (unchanged formula) |
| Occasion count | `count(*)` active transactions with that `occasion_id` |
| Chip counts | over the derived lists (persons: status; transactions: direction) |
