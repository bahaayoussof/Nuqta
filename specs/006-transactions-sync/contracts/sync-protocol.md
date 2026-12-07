# Contract: Sync Protocol and Local Store — changes for Transactions Sync (006)

Delta to [004 sync-protocol](../../004-offline-first/contracts/sync-protocol.md) and to the 005 store
contract ([005 sync-protocol](../../005-transactions/contracts/sync-protocol.md)). Sections not
listed are unchanged. Module boundaries unchanged: repositories → `services/local`; only
`services/sync` and `services/auth` talk to Supabase. Moved from 005 (2026-12-03 split).

## Local store API (`accountStore.ts`) — changes

| Member | Change |
|---|---|
| `SyncErrorCategory` | + `'dependency_missing'`, + `'id_collision'` (transactions; U9) |
| `nextOps(now)` / `nextAttemptAt(now)` | + waiting predicate (research R4), applied **after** the existing head-op rule (head = `min(seq)` of the record over all its ops, any state — unchanged): a `transaction` head op whose **effective references** (below) name a local person/occasion with `server_version IS NULL` is not returned / not timed |
| hold predicate (005, `entity <> 'transaction'`) | removed — replaced by the waiting predicate above |
| `waitingOn(op)` (new) | Same predicate for one op → boolean |
| `markInFlight(op)` | `UPDATE … SET state='in_flight', attempts = attempts + 1 WHERE seq = ? AND state = 'pending'`; returns `changes === 1`. `false` = op no longer queued (or no longer pending) → engine sends nothing for it. Applies to all entities (approved U6); 004 persons/occasions behavior otherwise unchanged (regression suite, quickstart §1) |
| `markWaiting(op)` (new) | `UPDATE … SET state='pending', attempts = attempts - 1, last_error = NULL WHERE seq = ? AND state = 'in_flight'`; `next_attempt_at` unchanged; returns `changes === 1`. Accounting proof: §Attempt accounting |
| `discardPlan(entityId)` (new) | `{kind:'n/a'} \| {kind:'simple'} \| {kind:'cascade', ids, n} \| {kind:'refused', n} \| {kind:'changed'}` — data-model §5 |
| `discard(entityId, expected?)` | When `expected` is given (person/occasion never confirmed): in one write transaction that takes the write lock **before** re-reading (exclusive/immediate, never a deferred read-then-write), first reject if any op of X or of a current dependent is `in_flight` (explicit check, independent of `expected`), then recompute the plan and compare kind + sorted dependent ids; either rejection → `DiscardChangedError` before any write, nothing changed (records, ops, `sqlite_sequence`); else delete X + dependents (records and ops) atomically and log `discarded`. Without `expected`: 004 behavior (transactions, confirmed records). Race contract: §Discard vs send |
| `locate`, `initialize` | iterate person, occasion, transaction |

## Effective references of a queued transaction op (FR-021, FR-021a)

Approved 2026-12-03: references = last server-confirmed state + the head op's own changes; only the
head op is sendable; later edits/archive wait until the head op is resolved (confirmed, or
discarded/resolved through Needs Attention).

Only a record's **head op** is ever sent (004 rule, unchanged: later ops of the same transaction —
edits, archive — can never be selected while an earlier op, including a waiting or blocked create,
is still queued). So the references that matter are those the head op asks the server to hold
after it is applied:

```text
effectiveRefs(head op O of transaction T), for K in (person_id, occasion_id):
  O.payload has key K           → O.payload[K]          (occasion_id null = no occasion)
  else T.server_snapshot exists → T.server_snapshot[K]  (T's last server-confirmed value)
  else                          → T[K]                  (current local value; fallback only)
waiting(O) = O.entity = 'transaction' AND
             ( exists local person   p.id = eff.person_id   AND p.server_version IS NULL
            OR exists local occasion c.id = eff.occasion_id AND c.server_version IS NULL )
```

- A create's payload always holds both keys; an edit/Keep-mine payload holds a key only when it
  changes it (field-scoped, 004); an archive payload holds none.
- Why not the current local record alone: the local record is the projection of the snapshot plus
  **all** queued ops (`rebase`), so it may already contain a re-point made by a *later* op. Using it
  for an earlier head op would hold an unrelated edit behind a later op's dependency (contradicts
  FR-021a) — or, for an op that re-points and a later op that re-points back, let the earlier op go
  out early. The snapshot is exactly "current local references without the queued changes"; the
  head op's payload then applies its own changes. Earlier ops never exist for a head op, so no
  further overlay is needed.
- **The confirmed references stay available while local edits are queued**: `server_snapshot` is
  written only from a server row (`setSnapshot` in `confirm`, `applyPull`, and the 004 resolve
  actions that re-read the server); `writeChange` and `rebase` change only the projected columns
  and never the snapshot. So after any number of local re-points, `server_snapshot.person_id /
  occasion_id` is still the last server-confirmed value. Implementation must keep this (planned test E2).
- The fallback (no snapshot on a non-create head) cannot occur in 004's model (`confirm` and
  `applyPull` always set the snapshot); it uses the current local value, which can only wait longer,
  never send earlier.
- A referenced id with no local row is **not** waiting: the server decides (`23503` →
  `dependency_missing`, FR-021d), as before.
- `nextAttemptAt` uses the same predicate, so a waiting op never arms the timer.

Scenarios (each a test in [quickstart §1](../quickstart.md)):

| # | Queue | Result |
|---|---|---|
| S1 | P create (unconfirmed) → T create(P) → T edit(amount) | T create waits (payload P unconfirmed); T edit is not the head → not selectable. P confirmed → T create sent → confirmed → T edit becomes head, refs from snapshot (P confirmed) → sent. Server order P, T create, T edit |
| S2 | P create (unconfirmed) → T create(P) → T archive | As S1: archive never selectable before T create is confirmed; then sent with the version guard |
| S3 | T confirmed (P1, O1) → T edit(person_id = P2 unconfirmed) → T edit(note) | Edit 1 waits on P2; edit 2 waits behind it (head rule). Same with `occasion_id = O2` unconfirmed. `occasion_id = null` never waits on an occasion. An edit of only amount/note with snapshot refs confirmed is not waiting |
| S4 | P, O creates → T create(P, O); P confirmed, O not | T create still waits (OR); all T ops stay pending; attempts unchanged |
| S5 | S4, then O confirmed | T create selectable in the same pass; T's ops then go out one by one in `seq` order; unrelated persons/occasions/transactions kept syncing throughout (FR-021c) |

## Attempt accounting (FR-021b)

`attempts` counts real sends only (004 R6: "sends including the one that just failed").

```text
pending ──nextOps (not waiting)──> markInFlight: state pending→in_flight, attempts += 1   (one row, conditional)
in_flight ──confirmed──> row deleted
in_flight ──retryable──> markRetry: state → pending, attempts unchanged, backoff from attempts (004)
in_flight ──blocked / attempts cap──> markBlocked (004)
in_flight ──23503 and waitingOn(op)──> markWaiting: state in_flight→pending, attempts -= 1  (conditional)
pending + waiting(O) ──(no state change, no write)──> stays pending; not selected, not timed
in_flight ──app restart──> resetInFlight → pending, attempts unchanged (the send may have landed; 004)
```

Invariant: every `-1` is paired with exactly one `+1` of the same send. Proof from the guards: the
`+1` happens only on the `pending → in_flight` transition and the `-1` only on the
`in_flight → pending` transition made by `markWaiting`; each conditional `UPDATE` matches only in
its source state, so a second `markWaiting` (or one after a restart reset the op to `pending`)
changes 0 rows and leaves `attempts` alone. Between the two transitions only the engine's own run
touches the row (`discard` refuses in-flight ops; `resetInFlight` runs only at open, before the
engine). Hence: ordinary waiting = no write at all = 0 attempts; the defensive `23503` path nets 0;
attempts from earlier genuine failures stay exact; backoff for every other category is unchanged.
No `max(…, 0)` clamp — a negative value would hide a bug, and tests assert it never happens.

## Discard vs send (F10, FR-022b/d)

Both sides write the same `outbox` row; SQLite allows one writer at a time, and the discard
transaction holds the write lock from its re-check to its commit (the existing `inTx` already runs
`withExclusiveTransactionAsync` — `BEGIN EXCLUSIVE` in the `node:sqlite` test adapter; the discard
must keep using it). So exactly one order happens:

| Order | Outcome |
|---|---|
| Discard commits first | The op row is gone; the engine's later `markInFlight` (conditional on `seq` + `pending`) changes 0 rows → nothing is sent, even though the engine still holds the op object read by `nextOps` |
| `markInFlight` commits first — including after the confirmation dialog was shown and before the user taps confirm | The discard's explicit in-flight check (under the write lock, before any write) sees an `in_flight` op of X or a dependent → `DiscardChangedError`; every record, op and `sqlite_sequence` value unchanged (`cascade.changed`); the user sees the new situation (FR-022b) |
| Discard holds the lock while `markInFlight` runs | `markInFlight` waits (`busy_timeout`) or fails busy; it then runs after the commit → first row of this table |

The engine sends only the op object whose `markInFlight` returned `true`. That object's payload
equals the stored row: a `pending` head op's payload can change only through `writeChange`'s
blocked-validation merge, which requires state `blocked`, and only the engine changes op states
between `nextOps` and `markInFlight`. To be proven by the planned real-SQLite tests, orderings
(a)–(d) in quickstart §1 (two `node:sqlite` connections on one WAL file) — not by the boolean
alone.

## Operation → request → outcome — transactions

Identical to persons/occasions (004 table) with table `transactions` and columns
`TRANSACTION_COLUMNS = 'id, person_id, occasion_id, direction, amount_minor, transaction_date,
note, archived_at, created_at, updated_at'` + `version, last_op_id`.

| Op | Request | Outcomes |
|---|---|---|
| create | `insert({...payload, id, user_id, last_op_id})` | 2xx → confirmed; `23505` → read: visible → confirmed, else blocked `id_collision` (FR-019c; dedicated Needs Attention reason `sync:reason.idCollision`, U9 — transactions only; persons/occasions keep the 004 `server_error` behavior unchanged); `23503` → see below |
| update | `update({...changedFields, last_op_id}).eq(id).eq(version, base).is(archived_at, null)` | 004 reconciliation: `last_op_id` match → confirmed; archived → `archived_remotely` ("deleted elsewhere"); version moved → `conflict`; missing → `not_found`; `23503` → see below |
| archive (= delete) | `update({archived_at: now, last_op_id})` with the same guard | archived on server → confirmed; else 004 reconciliation |

**`23503` (referenced person/occasion not found for this account)** — `classify` →
`blocked('dependency_missing')`. Engine: `waitingOn(op)` true → `markWaiting(op)` (net zero
attempts, §Attempt accounting; FR-021d); false → `markBlocked(op,'dependency_missing')` → Needs
Attention `reason.dependencyMissing` with Edit / Discard.

## Error classification — change

| Server answer | Category | Handling |
|---|---|---|
| `23503` | `dependency_missing` | blocked unless still waiting (above) |
| `23505` on a transaction create + row not visible to this account | `id_collision` | blocked; Needs Attention card with the dedicated message; action **Discard only** — no Retry (the same id cannot succeed) |

All other rows of the 004 table unchanged.

## Sync loop — changes

```text
pass:
  op = first due nextOps (head ops only; waiting heads never returned)
  if !(await markInFlight(op)) → continue          // F10: removed/changed meanwhile; nothing sent
  send op (the object markInFlight accepted)
  blocked(dependency_missing) && waitingOn(op) → markWaiting(op)
pull (when nothing sendable and nothing in flight):
  pullAll() — §Full pull; owner re-checked; applyPull per entity (004 rule:
  a record with queued ops is never overwritten)
```

Waiting ops do not hold the pull back (the pull skips records with ops, 004 FR-005).

## Full pull (FR-024, research R8)

```text
for table in (persons, occasions, transactions):      -- each paged independently
  cursor = none; seen = {}
  loop:
    page = select(cols).order('id').limit(PAGE)[.gt('id', cursor)]   -- PAGE = 1000 (requested)
    error / auth failure → whole pull fails, nothing written
    page empty → table complete; break
    any id already in seen → whole pull fails (server ignored the cursor), nothing written
    append page; cursor = id of the page's last row
only after all three tables complete → initialize (one transaction) or applyPull
```

- **End of data = an empty page**, never "a page shorter than `PAGE`": the server may cap a page
  below the requested `limit` (PostgREST `max_rows`), so a short page only means "continue". This
  costs one extra request per table and makes correctness independent of the `max_rows` value.
- `id` is the primary key (unique, immutable) → total, deterministic order; `gt` on the last id
  returned never skips or repeats a row that existed for the whole pull.
- Rows inserted/changed by another writer during a multi-page pull may be seen in the next pull
  only — the same non-snapshot read 004 already does per table, acceptable under the single active
  device policy (004 D1). The pull runs only when nothing is sendable or in flight on this device.
- All-or-nothing unchanged: no local write before every page of every table arrived (004 R9).

## First-time setup

`initializeStore` → `pullAll` (§Full pull) → one transaction writes all three + profile +
`initialized_at` (004 R9 all-or-nothing, FR-024).

## Engine `onChange` / issue actions

Invalidate `persons`, `occasions`, `transactions` and `['sync','issues',userId]`.

## Requests in flight / local access

Unchanged (004).
