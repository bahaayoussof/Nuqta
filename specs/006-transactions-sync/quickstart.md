# Quickstart / Validation: Transactions Sync (006)

How to prove the feature works. Steps marked **[GATED]** need a separate explicit user approval
(DEV database, live tests, builds, device). Nothing here installs dependencies. Moved from 005
quickstart (2026-12-03 split); device check IDs kept (D2) plus D6-006.

## Prerequisites

- Node 22.18 (built-in `node:sqlite`), `npm ci` already done; Expo SDK 57 project as on `master`.
- No new dependency: `expo-sqlite`, `expo-file-system`, `expo-crypto` are already direct deps.

## 1. Automated (no network)

**Status: planned — none of the tests below has been written or run yet.** Every "Proves" column
states what a test must show once it exists and passes; nothing here is evidence yet.

```text
npm run typecheck          # baseline: only src/dev/DesignSystemPreview.tsx:139
npm run lint
npm test                   # all suites; baseline B005 (recorded by 005 T063-005) must still pass
```

| Area | Tests (new unless noted) | Proves |
|---|---|---|
| Dependencies | `tests/integration/sync/dependencies.test.ts` | FR-021–021d/SC-002, scenarios S1–S5 of [sync-protocol](contracts/sync-protocol.md#effective-references-of-a-queued-transaction-op-fr-021-fr-021a): (S1) create then amount edit before person confirmed → edit never sent before create; (S2) create then archive before person confirmed → archive never sent before create; (S3) edit re-pointing a confirmed txn to an unconfirmed person / occasion waits, a later note edit waits behind it, `occasion_id = null` does not wait; re-point to P2 then back to P1 → first op still waits on P2; (S4) person confirmed, occasion not → still waiting; (S5) all confirmed → ops sent in `seq` order. In every scenario an unrelated person/occasion/transaction op syncs meanwhile; dependency blocked → waits indefinitely; ref to an id with no local row → sent, server decides; `23503` → waiting or `dependency_missing`. Approved-decision checks: (E1) only the head op is ever passed to `markInFlight` — later edit/archive ops of the same transaction are never returned by `nextOps` while the head is pending, waiting, in flight or blocked; (E2) confirmed txn (P1) + queued edits re-pointing to P2 then P3: `server_snapshot.person_id` is still P1 after each `writeChange`/`rebase`, and the head op's effective ref is P2 (not the local P3); (E3) amount-only head edit while a later op re-points to unconfirmed P3 → head sent (refs from snapshot), later op waits; (E4) head blocked (needs attention) → later ops wait until it is confirmed or discarded/resolved |
| Attempt accounting | same file + `tests/unit/local/outboxStates.test.ts` | Waiting (predicate) → no write, `attempts` byte-equal across many passes; op with `attempts = 2` from earlier `server_error`s → 23503-while-waiting → back to 2; `markWaiting` called twice → second changes 0 rows, attempts unchanged; `markWaiting` on a `pending` op → 0 rows; never negative; `markRetry` backoff for network/server/unknown unchanged vs 004 (existing `backoff.test.ts` green) |
| Idempotency | `idempotency.test.ts`, `conflict.test.ts`, `keep-mine.test.ts` (existing, parametrized over `transaction`) | FR-019a–f/SC-006 incl. false conflict, no doubled amount; **U9**: transaction create `23505` + row not visible → blocked `id_collision`, Needs Attention shows `sync:reason.idCollision` with **Discard** as the only action (no Retry offered), never re-created under another id; person/occasion create in the same situation → still 004 `server_error` with its 004 actions, unchanged |
| 004 sync regression (U6) | existing 004 person/occasion cases re-run **unchanged** (transaction cases are added alongside, never replacing or editing them): `tests/unit/sync/{syncEngine,backoff,sync-log,syncIssueView,syncIndicator}.test.ts`, `tests/unit/local/accountStore.test.ts`, `tests/integration/sync/{ordering,offline-crud,idempotency,conflict,keep-mine,large-queue,reconcile,record-sync-state,sync-issues,sync-trigger,validation-block}.test.ts`; new cases in `outboxStates.test.ts` | Persons/occasions sync exactly as in 004 (same requests, order, outcomes, attempts, backoff); new: `markInFlight` on a person and an occasion op that is `in_flight`, `blocked` or deleted → `false`, row unchanged, 0 requests; on `pending` → `true`, attempts + 1 |
| Cascade discard | `tests/integration/sync/cascade-discard.test.ts` | SC-010(b): every FR-022b case for person and occasion; injected failure → 100% unchanged; confirmed/unrelated never removed; seq unchanged; **U7**: exactly one `sync_log` row per removed record (X + each dependent), `outcome = 'discarded'`, only ids/entity/kind columns set, no field value anywhere in the row; failed/refused discard → 0 new log rows |
| Discard vs send race | `tests/integration/sync/discard-race.test.ts` (real SQLite: two `node:sqlite` connections on one WAL file, interleaved with explicit `BEGIN EXCLUSIVE`/`COMMIT`) | (a) discard commits before `markInFlight` → `markInFlight` returns false, the engine — still holding the op object from `nextOps` — sends **0** requests (fake backend count); (b) `markInFlight` commits first → discard throws `DiscardChangedError`, every record/op/`sqlite_sequence` equal to before; (c) discard holds the write lock while `markInFlight` runs → it waits/fails busy, then 0 rows, 0 requests; (d) dialog-open ordering: dependent T = create referencing a confirmed person + queued edit re-pointing to unconfirmed X; `discardPlan(X)` returns `cascade` (dialog shown); connection A runs `nextOps` + `markInFlight` on T's create and commits; then connection B runs `discard(X, expected)` → `DiscardChangedError` from the in-flight check, all tables and `sqlite_sequence` byte-equal by content to the snapshot taken before B began; T's send proceeds; after its confirmation `discardPlan(X)` → `refused`; plus the existing all-or-nothing, order and unrelated-record assertions after each |
| Delete reaches server | `tests/integration/transactions/delete.test.ts` (sync cases, fake transactions backend) | SC-010(a-server): a locally archived transaction (confirmed or not) reaches the fake server as an archived row exactly once |
| Hold → waiting | `tests/integration/sync/dependencies.test.ts` | Changes held by 005 (FR-018h) are sent in original order under the waiting rule, each exactly once (US5 #14; task T080) |
| Pull paging | `tests/unit/sync/remote.test.ts` (extended; fake PostgREST honoring `order`/`gt`/`limit` and a configurable `max_rows` cap) | cap 3 < page 1 000 → all rows fetched; 2 345 rows → complete; exactly 1 000 and 2 000 rows (page boundary) → complete, ends on an empty page; 0 rows → one empty page; empty final page always requested; failure on page 3 of transactions → pull fails, `initialize`/`applyPull` never called, store byte-equal; persons/occasions/transactions with different counts paged independently (separate cursors); repeated id → failure, no write |
| Copy | `tests/unit/sync/i18nParity.test.ts` (existing) | new `sync` keys at ar/en parity, `{{n}}` only |

## 2. Live DEV **[GATED]**

1. User approves: restore DEV if paused, apply `0010` + `0011`.
2. `npm run test:integration -- -t "0010"` — G18–G26 with disposable users only; cleanup verified
   (0 users, 0 rows).
3. Account-deletion suite incl. transactions (G24).
4. Advisors security + performance; record the Data API "Max rows" setting (informational —
   paging correctness does not depend on it).

The live group proves server guarantees only (G18–G26 + C1-live request shape). Client-side
version filtering and reconciliation (C1) are proven by the §1 fake-backend tests, never claimed
from RLS.

## 3. Device **[GATED]** — reference phone (OnePlus NE2215, Android 15, release build)

| # | Scenario | Pass |
|---|---|---|
| D2 | Offline: new person + occasion + 2 transactions (one linked), edit one, delete another; reconnect | Server = device, 0 duplicates, 0 rejections (SC-002) |
| D6-006 | ar-RTL + en-LTR, light + dark: Needs Attention transaction cards and cascade dialogs | DESIGN.md §54 (SC-008 for these screens) |

No real user store and no A/B store is used or modified; 004 A/B backups stay untouched.
