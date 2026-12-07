# Research: Transactions Sync (006)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

## Findings from the 004 code that drive the design

| # | Code today | Why it matters for 005 |
|---|---|---|
| F6 | `nextOps` (`accountStore.ts:323`) = head op per record, no cross-record rule | A transaction create can overtake its person (FR-021) |
| F7 | `remote.classify` (`remote.ts:40`): `23503` (FK) falls to `unknown_error` (retried until blocked) | FR-021d needs a specific outcome |
| F8 | `sendOp` create `23505` + invisible row → `blocked('server_error')` (`remote.ts:108`) | FR-019c "needs attention"; for transactions mapped to a dedicated `id_collision` reason (approved U9) |
| F9 | `pullAll` (`remote.ts:145`) selects each table with no range; no `supabase/config.toml` in the repo, so the hosted default `max_rows = 1000` applies | Silent truncation above 1,000 rows per table. SC-004 targets 2,000 transactions → paging required (also fixes persons/occasions) |
| F10 | `markInFlight` (`accountStore.ts:356`) does not check that its row still exists; the engine sends the in-memory op | A cascade discard committed between `nextOps` and `markInFlight` would still send a "never sent" transaction |
| F11 | `locate`, `initialize`, `pullAll`, engine pull, `useSyncEngine.onChange`, `runSyncIssueAction` hard-code person + occasion | Extend each list by `transaction` |

---
## R4 — Dependency-aware sending (FR-021–021d, SC-002)

**Decision**: one extra predicate in `nextOps` and `nextAttemptAt`, AND-ed after the existing
head-op condition (`o.seq = min(seq)` of the record over **all** its ops, any state — so later ops
of a transaction can never overtake its waiting or blocked create). A transaction head op is not
eligible while its **effective references** name a person/occasion that exists locally with
`server_version IS NULL`. Effective reference per key = the head op's payload value when the key is
present, else the transaction's last server-confirmed value (`server_snapshot`), else (cannot occur
in 004's model) the current local value. Full definition, rationale and scenarios S1–S5:
[sync-protocol §Effective references](contracts/sync-protocol.md#effective-references-of-a-queued-transaction-op-fr-021-fr-021a).

```sql
-- K in (person_id, occasion_id); t = the op's transaction row
eff_K = CASE WHEN json_type(o.payload, '$.K') IS NOT NULL THEN json_extract(o.payload, '$.K')
             WHEN t.server_snapshot IS NOT NULL      THEN json_extract(t.server_snapshot, '$.K')
             ELSE t.K END
AND NOT (o.entity = 'transaction' AND (
  EXISTS (SELECT 1 FROM persons   p WHERE p.id = eff_person_id   AND p.server_version IS NULL)
  OR EXISTS (SELECT 1 FROM occasions c WHERE c.id = eff_occasion_id AND c.server_version IS NULL)))
```

- Payload alone is not enough (an edit carries changed fields only; an archive carries none); the
  current local record alone is not enough either (it already contains later queued re-points).
  The snapshot + head payload is the state the server will hold after this op.
- Covers FR-021 (create payload holds both refs) and FR-021a (an edit or Keep-mine payload holds a
  ref only when it changes it; unchanged refs come from the confirmed snapshot); archives inherit
  the confirmed refs.
- Waiting ops are never selected → never `markInFlight` → no attempt, no back-off, never blocked
  by waiting (FR-021b); they do not arm the timer (FR-021b) and stay `pending` → shown as pending,
  counted in every unsynchronized count (FR-023).
- Head-op-per-record rule unchanged → only the same transaction's later ops wait (FR-021c).
- A ref to a record not present locally is not waiting; the server decides (FR-021d).
- `json_extract` is built into SQLite ≥ 3.38 (expo-sqlite 57 and Node 22 `node:sqlite` both ship
  newer); to be confirmed by a planned test, not assumed.

**FR-021d**: `classify` maps `23503` → `blocked('dependency_missing')` (new `SyncErrorCategory`).
The engine, before `markBlocked`, asks `store.waitingOn(op)` (same predicate, one op); if true →
`store.markWaiting(op)`, no block. Otherwise blocked with reason `reason.dependencyMissing` (Needs
Attention: Edit / Discard).

**Attempt accounting**: `markInFlight` (`pending → in_flight`, `attempts + 1`) and `markWaiting`
(`in_flight → pending`, `attempts − 1`) are each a single conditional `UPDATE` guarded by the
source state, so a refund can only follow its own increment and can never run twice; ordinary
waiting writes nothing. State machine and proof:
[sync-protocol §Attempt accounting](contracts/sync-protocol.md#attempt-accounting-fr-021b).

**Alternatives rejected**: global FIFO across records (one stuck op stalls everything — 004 R6);
a dependency table (more state to keep consistent); retry with back-off on FK errors (spends
attempts, violates FR-021b).

## R5 — Idempotency, versioning, false conflict (FR-019a–f, SC-006)

**Decision**: reuse 004 unchanged. Transaction id = client `randomUUID()`; each op its own
`op_id`; server `version` bumped by the existing `public.bump_version()` trigger; `last_op_id`
written by every create/edit/delete; `sendOp`'s version + `archived_at is null` guard and
reconciliation read apply verbatim because the server column for "deleted" is named
`archived_at` (R7). Outcomes map 1:1 to FR-019c/d (confirmed / `archived_remotely` = "deleted
elsewhere" / `conflict` / `not_found`). False conflict (FR-019f) is inherent and accepted; Keep
mine re-applies field-scoped absolute values (`amount_minor`, never a delta, never a balance —
FR-019e). No code change in `remote.ts` beyond the `TABLES` entry, the `23503` mapping, the
transaction `id_collision` outcome (U9) and paging.

## R6 — Cascade discard, eligibility, atomicity (FR-022–022f, SC-010)

**Decision**: two store functions, both pure SQL in one transaction:

- `discardPlan(entityId)` → `{ kind: 'simple' } | { kind: 'cascade', ids, n } | { kind:
  'refused', n } | { kind: 'n/a' }`. Rules (FR-022b): X is a person/occasion with
  `server_version IS NULL` and a blocked head op, else `n/a` (existing discard path unchanged).
  Dependents (FR-022a) = transactions whose current `person_id`/`occasion_id` = X **or** that have
  any outbox op with `json_extract(payload,'$.person_id'|'$.occasion_id') = X`, active or deleted.
  Any dependent with `server_version IS NOT NULL` → `refused` (n = those). Any dependent op
  `in_flight` → treated as changed (see below). None → `simple`.
- `discard(entityId, expected?)` — inside `inTx` (write lock held from the start): first, if any
  outbox row of X or of a current dependent is `in_flight` → throw `DiscardChangedError` before
  any write (explicit condition — `expected` alone would not show an op that went in flight after
  the dialog opened, because kind and dependent ids can stay the same); then recompute the plan;
  if `kind` or the sorted dependent id list differs from `expected` → throw `DiscardChangedError`
  (→ `cascade.changed`). Either rejection rolls back with no record, op or `sqlite_sequence`
  change.
  Otherwise delete the outbox rows of X and every dependent, then the records of X and every
  dependent (all never-confirmed, so nothing to rebase), append one `sync_log` row per removed
  record (`outcome: 'discarded'`, ids only — FR-036; approved U7). Any SQL error → rollback →
  `cascade.failed`.

**F10 race fix**: `markInFlight` becomes `… WHERE seq = ? AND state = 'pending'` and returns
`changes === 1`; the engine sends only an op it accepted and skips (re-reading `nextOps`) on
`false`. `discard(…, expected)` takes the write lock before its re-check. Together: discard first →
the stale in-memory op is never sent; `markInFlight` first → discard refuses and nothing changes.
The boolean is not the proof by itself — the planned (not yet run) ordering tests on real SQLite will be
([sync-protocol §Discard vs send](contracts/sync-protocol.md#discard-vs-send-f10-fr-022bd)).

**Rationale**: re-validation inside the write transaction is the only way "evaluated at confirm"
holds (the write lock, taken before the re-read, blocks concurrent writers until commit). Deleting directly instead of `rebase`
is equivalent for records with no snapshot and no ops.

## R7 — Server table and ownership (FR-005, FR-019b, FR-026)

**Decision**: migration `0010_create_transactions.sql` (written, not applied — gated):
`transactions` with `archived_at` as the "deleted" marker (user-facing "Delete transaction" = one-way
archive, P1), `version`/`last_op_id` from the start, `bump_version` + `moddatetime` triggers,
`amount_minor bigint check (1..1_000_000_000)`, note rule as persons/occasions.

Ownership of references: **composite foreign keys** `(person_id, user_id) → persons (id, user_id)`
and `(occasion_id, user_id) → occasions (id, user_id)`, requiring new `unique (id, user_id)` on
persons and occasions (additive). Account deletion (FR-026) relies on three facts:
`transactions.user_id → profiles (id) on delete cascade` (new, same as persons `0003` and occasions
`0006`); `profiles.id → auth.users on delete cascade` (`0001`, unchanged); the two composite FKs
stay `NO ACTION`. Deleting the auth user therefore cascades, within one statement, to the profile
and from it to persons, occasions and transactions. `NO ACTION` is checked after the statement's
cascaded deletes (PostgreSQL: "NO ACTION … check at end of statement"), when no referencing
transaction remains; `RESTRICT` is checked immediately and would block. Reference integrity is not
weakened: outside account deletion, persons/occasions are never deleted by clients (no delete
policy) and `NO ACTION` still rejects any statement that would leave a transaction pointing at a
missing row. The ordering claim is documented behavior, to be **proven only by live G24** (gated,
not yet run).

A reference to another user's or a missing row → `23503`; archived rows are valid targets (P6). RLS mirrors occasions: select own, insert own + not archived,
update own active, no delete policy.

**Alternatives rejected**: trigger-based ownership check (more SQL, `security definer` concerns);
RLS `with check` sub-select (runs under the caller, but duplicates what an FK enforces natively and
misses the account-deletion ordering question); a separate `deleted_at` column (would fork
`sendOp`'s guard and reconciliation).

## R8 — Full pull with paging (FR-024, SC-004)

**Decision**: `pullAll` pages each table independently by keyset:
`.order('id').gt('id', last).limit(1000)`, and a table is complete only when a page returns **zero
rows**. A page shorter than requested is not treated as the end, because the server can cap pages
below the requested `limit` (`max_rows`), so correctness does not depend on `max_rows` being
1 000 (the earlier "stop below 1 000 rows" rule would truncate silently under a lower cap). A
repeated id across pages fails the pull. All pages of all three tables are fetched before
`initialize`/`applyPull` writes (all-or-nothing preserved, 004 R9). Transactions selected
including archived ones (needed so local deletes confirm and history stays consistent). Contract:
[sync-protocol §Full pull](contracts/sync-protocol.md#full-pull-fr-024-research-r8).

**Rationale**: closes F9 for every entity; uses only standard PostgREST filters (`order`, `gt`,
`limit`) on the primary key — a total, immutable order — and needs no count. Cost: one extra
(empty) request per table per pull. Incremental pull (`updated_at` cursor) stays out of scope
(004 known ceiling), re-measured by SC-004.

**`max_rows` verification** (read-only, gated with the other DEV steps): read the project's Data
API "Max rows" setting in the dashboard and record it. Informational only — tests cover a cap
lower than the page size.

## R10 — Query keys and invalidation (sync part)

Defined in [005 research R10](../005-transactions/research.md). This feature adds the engine
`onChange`, `runSyncIssueAction` and cascade-discard invalidation of `transactions`, `persons` and
`occasions`.

## R14 — Test strategy (sync part; detection and the 004 fixture moved to 007 and 005)

- **Discard vs send race**: two `node:sqlite` connections on one WAL file (the store's and the
  discard's), interleaved explicitly with `BEGIN IMMEDIATE … COMMIT` steps; the fake backend
  counts requests.
