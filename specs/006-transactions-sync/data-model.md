# Data Model: Transactions Sync (006)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

Extends [004 data-model](../004-offline-first/data-model.md) and [005 data-model](../005-transactions/data-model.md)
(local schema v2, entity map). Only the differences are written here. Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

## 1. Server: `public.transactions` (migration `0010_create_transactions.sql`, written not applied)

| Column | Type | Rule |
|---|---|---|
| `id` | `uuid` PK | client-generated (FR-019a); `default gen_random_uuid()` only as a fallback |
| `user_id` | `uuid not null default auth.uid()` | `references profiles (id) on delete cascade` |
| `person_id` | `uuid not null` | composite FK `(person_id, user_id) → persons (id, user_id)`, NO ACTION |
| `occasion_id` | `uuid null` | composite FK `(occasion_id, user_id) → occasions (id, user_id)`, NO ACTION (MATCH SIMPLE: null = no check) |
| `direction` | `text not null` | `check (direction in ('RECEIVED','PAID'))` |
| `amount_minor` | `bigint not null` | `check (amount_minor between 1 and 1000000000)` — piastres (FR-002) |
| `transaction_date` | `date not null` | calendar date, no timezone |
| `note` | `text null` | `check (note is null or (note = btrim(note) and char_length(note) between 1 and 500))` |
| `archived_at` | `timestamptz null` | **"deleted"** (P1, one-way); named like persons/occasions so sync reuses the guard |
| `created_at` / `updated_at` | `timestamptz not null default now()` | `moddatetime(updated_at)` trigger |
| `version` | `bigint not null default 1` | server-owned; existing `public.bump_version()` trigger (FR-019b) |
| `last_op_id` | `uuid null` | written by every create/edit/delete (FR-019b) |

Also in 0010 (additive):
- `alter table persons add constraint persons_id_user_id_key unique (id, user_id)`; same for
  occasions (`occasions_id_user_id_key`) — targets of the composite FKs.
- Indexes: `transactions_user_id_idx (user_id)`, `transactions_person_idx (person_id, user_id)`,
  `transactions_occasion_idx (occasion_id, user_id)` (FK coverage for advisors).
- RLS (`0011_transactions_rls.sql`): `select` own; `insert` own `and archived_at is null`;
  `update` `using (own and archived_at is null) with check (own)`; **no delete policy**. Same shape
  as `0007_occasions_rls.sql`.

**Rollback** (documented in the file header, not executed): `drop table if exists
public.transactions; alter table persons drop constraint if exists persons_id_user_id_key; alter
table occasions drop constraint if exists occasions_id_user_id_key;` — safe only before any client
version that syncs transactions is released.

**Account deletion** (FR-026) — required FK shape:

| FK | Action | Source |
|---|---|---|
| `profiles.id → auth.users (id)` | `ON DELETE CASCADE` | 0001, unchanged |
| `persons.user_id`, `occasions.user_id → profiles (id)` | `ON DELETE CASCADE` | 0003 / 0006, unchanged |
| `transactions.user_id → profiles (id)` | `ON DELETE CASCADE` | 0010, new |
| `transactions (person_id, user_id) → persons (id, user_id)` | `NO ACTION` (not `RESTRICT`, not `CASCADE`) | 0010, new |
| `transactions (occasion_id, user_id) → occasions (id, user_id)` | `NO ACTION` (MATCH SIMPLE) | 0010, new |

Deleting the auth user cascades in one statement to the profile and from it to persons, occasions
and transactions. `NO ACTION` is checked after the statement's cascaded deletes, when no
transaction references the deleted persons/occasions any more, so the deletion succeeds;
`RESTRICT` would fail it. Integrity is not weakened: clients cannot delete persons/occasions (no
delete policy), and any other statement that would orphan a transaction still fails `23503`.
Research R7; to be proven by live G24 (gated, not yet run).

## 2. Local store — sync part

005's entity map is used unchanged; `applyPull`, `confirm`, `resolveKeepMine`, `resolveUseSaved`,
`retry`, `status` work unchanged on it (generic by entity). `locate` and `initialize` iterate all
three. 005's hold predicate is replaced by the waiting predicate (§4).

## 4. State transitions — queued transaction change

```text
Queued transaction change (only the record's head op is ever selectable — 004):
  pending --(effective ref unconfirmed)--> waiting (= pending, not selectable, no write)
  waiting --(dependency confirmed)--> pending (selectable)
  pending --markInFlight (attempts+1)--> in_flight --confirm--> (removed)
                              --retryable--> pending (+backoff, attempts kept)
                              --23503 & waitingOn--> waiting (markWaiting: attempts−1, net 0)
                              --23503 otherwise--> blocked(dependency_missing)
                              --conflict / archived_remotely / validation / ...--> blocked (004)
```

Effective references = head op payload over `server_snapshot` (last server-confirmed refs, which
local edits never overwrite); later ops wait until the head op is resolved. Definition and the
attempt-accounting proof:
[sync-protocol](contracts/sync-protocol.md#effective-references-of-a-queued-transaction-op-fr-021-fr-021a).

## 5. Cascade discard (FR-022–022f, research R6)

```text
dependents(X) = { t in transactions : t.person_id = X or t.occasion_id = X }
              ∪ { t : exists op of t with payload.person_id = X or payload.occasion_id = X }

plan(X):
  X not person/occasion, or X.server_version not null, or X head op not blocked → n/a (004 discard)
  dependents = ∅                                        → simple   (004 discard dialog)
  any dependent.server_version not null                 → refused  (n = confirmed dependents)
  any dependent op in_flight                            → changed  (try again)
  else                                                  → cascade  (n = |dependents|)

discard(X, expected): in one exclusive transaction (write lock taken before the re-read)
  1. any outbox row of X or of any current dependent has state 'in_flight'
       → DiscardChangedError('in_flight'), before any write; rollback; nothing changed
  2. recompute plan; differs from expected (kind or sorted dependent ids) → DiscardChangedError
  (no record, outbox row or sqlite_sequence value is modified on either rejection)
  -- in_flight race: markInFlight committed first (even after the dialog was shown) → step 1
  --   refuses, nothing changed; discard committed first → markInFlight changes 0 rows → never sent
  -- realistic case: dependent T whose create references another, confirmed person and whose
  --   later queued edit re-points to X — T's create is sendable and can go in flight while the
  --   dialog is open
  delete outbox rows of X ∪ dependents; delete records X ∪ dependents; log 'discarded' per record
  any error → rollback, nothing changed (cascade.failed)
```

Never touched: confirmed transactions, the other reference of a dependent, any other record or op.
Remaining `seq` values untouched (rows deleted, no renumbering).
