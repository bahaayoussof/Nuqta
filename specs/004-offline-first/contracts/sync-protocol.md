# Contract: Sync Protocol and Local Store API (004)

Client-side contract. Server side: [backend-api.md](backend-api.md). Data shapes:
[../data-model.md](../data-model.md).

## Module boundaries

```text
screens → features/{persons,occasions} hooks (TanStack Query)
        → services/{persons,occasions} repositories   (read/write local store only)
        → services/local/accountStore                 (SQLite, per account)
services/sync/syncEngine  ← triggers (app open, AppState active, after save, timer)
        → services/sync/remote                         (PostgREST calls, error classification)
        → services/auth/supabaseClient
```

Repositories never call Supabase after this feature. Only `services/sync/*` and
`services/auth/*` do.

## Local store API (`services/local/accountStore.ts`)

| Function | Behavior |
|---|---|
| `openAccountStore(userId)` | Opens `nuqta-<userId>.db`, sets pragmas, runs migrations, checks `meta.owner_user_id`. Opening needs **no valid session**; the caller opens only the current local account (`nuqta.activeLocalAccount`). Returns `{ store, initialized, syncPausedReason }` (local read/write allowed in every state) or throws `LocalStoreError('upgrade_failed' \| 'owner_mismatch' \| 'storage_full' \| 'io')`. |
| `setActiveLocalAccount(userId)` / `getActiveLocalAccount()` | Maintain `nuqta.activeLocalAccount` (data-model §3 Sync gating). Setting a new id first adds the previous id (if its store exists) to `nuqta.lockedStores` (inactive). Never moves data between stores. |
| `removeAccountStore(userId, { signOut })` | The removal sequence of data-model §3 "Removal marker" (marker → delete files → local Supabase sign-out if the session is this id's → forget cache → clear lists + marker). Used only by the user's explicit sign-out removal choice (D2: "Remove from this device and sign out" or confirmed "Delete and sign out" — never by sign-out alone), by the user's confirmed "Remove from this device" after a confirmed deletion, and by `removeInactiveStore` — **never** by a sync pause. |
| `deactivateCurrentStore(userId)` | Sign out and keep (D2 revised): stop the engine, `markLocked(userId)`, clear `nuqta.activeLocalAccount`, local Supabase sign-out, forget cache. Never removes files, records or ops. |
| `listInactiveStores()` | From `nuqta.lockedStores`: `[{ userId, inactiveSince }]` for the removal screen; the UI shows only `inactiveSince` as a date label, never the id. Excludes the current local account. |
| `removeInactiveStore(userId)` | FR-017e. Refuses (throws) if `userId === getActiveLocalAccount()`; otherwise `removeAccountStore(userId, { signOut: false })` — the stored session (the current account's) is never touched, `nuqta.activeLocalAccount` is never changed, only that store's files and list entry are removed; crash-safe via the removal marker. |
| `markLocked(userId)` / `clearLocked(userId)` / `hasLockedStores()` | Maintain the **inactive**-store list `nuqta.lockedStores` (entries `{ userId, inactiveSince }`, format approved 2026-10-29 at planning level, data-model §3). `markLocked` (sets `inactiveSince = now`) only when another account becomes current or on Sign out and keep — never because of an expired session or uncertain account status; `clearLocked` when that account becomes current again or its store is removed; `hasLockedStores()` → boolean only (inactive entries or IR-1 candidates), for the Welcome notice (FR-017b). A missing/corrupt value reads as empty and never causes an open or delete. Never exposes ids to the UI. |
| `discoverUnindexedStores()` | IR-1 (planned, T068 gated; `expo-file-system`, compatibility unverified). App start after `completePendingRemovals`, before any open. Read-only listing of the SQLite directory; returns in-memory **unverified candidates** = names matching exactly `nuqta-<uuid>.db`, minus the current local account, ids in the removal marker and ids already in `nuqta.lockedStores`. Never opens, reads, syncs, reassigns, lists for removal, writes or deletes; never treats the name's id as the owner. Ownership only via `openAccountStore` after that account signs in (`owner_user_id` match). Idempotent; a crash changes nothing. |
| `store.pauseSync(reason)` / `store.resumeSync()` | Set/clear `meta.sync_paused_reason` (`auth_required`, `deletion_pending`, `account_deleted`); `resumeSync` refuses `account_deleted`. Never touches records or ops. |
| `beginAccountDeletion(store)` | Account deletion started on this device (data-model §3 "Account deletion", rule 1). One tx: `meta.deletion_request_id = randomUUID()`, `deletion_secret` (32 random bytes hex), `deletion_requested_at`, `sync_paused_reason = 'deletion_pending'`; then stop the engine. Returns `{ requestId, verifier }` for the `delete` call. Pending changes are not synced first; local use continues. |
| `reconcilePendingDeletions()` | App start / foreground / Retry, online only, after `completePendingRemovals`. For the current local account and every inactive store whose meta is `deletion_pending`: read `meta.deletion_*`, call `delete-account` `status`. `completed` → `markAccountDeleted(id)`; `not_completed` → `resolveDeletionFailed(id)`; `unknown` / request error → no change. Never treats a timeout, network error, `401`, `5xx` or `unknown` as deletion. |
| `markAccountDeleted(userId)` | Deletion confirmed (`200` or `completed`). One tx: `sync_paused_reason = 'account_deleted'`, `account_deleted_at`; records and ops kept, ops never sent. The UI then shows the keep/remove dialog; nothing is removed here. |
| `resolveDeletionFailed(userId)` | One tx: clear `meta.deletion_*`; `sync_paused_reason := null` (or `auth_required` without a valid session). Data and outbox untouched; sync resumes when the gate allows. Ordinary same-account sign-in never calls it (user decision 2026-11-02). |
| `completePendingRemovals(sessionUserId)` | At app start, before any `openAccountStore`: finishes every marked removal (idempotent); signs the stored session out locally if it belongs to a marked id. |
| `store.writeChange(entity, kind, id, values)` | One exclusive tx. create: insert record + op with all editable columns. update: `diff = values` vs current local record; empty → no-op (returns record, no op); else, if the head op is blocked `validation`, merge `diff` into its payload (new values win) and set it `pending`; otherwise insert an op with payload = `diff`. archive: op `{}`. Then `rebase(entityId)` (sets `sync_state`). Returns the record. |
| `store.rebase(entityId)` (internal) | Record editable fields + `archived_at` := `server_snapshot` overlaid with all ops of the record in `seq` order (data-model projection invariant); recompute `sync_state`. Runs inside the caller's tx. |
| `store.list(entity)` / `store.get(entity, id)` | Local reads, including `sync_state` for markers. |
| `store.applyPull(entity, rows)` | One tx: per row, skip if record has outbox ops; else upsert + `server_version`, `server_snapshot`, `sync_state='synced'`. |
| `store.initialize(rowsByEntity)` | One tx: `applyPull` for both entities + set `initialized_at`. |
| `store.nextOps()` | Head op per `entity_id` with `state='pending'` and `next_attempt_at <= now`, ordered by `seq`. |
| `store.markInFlight(op)` / `markRetry(op, category, delayMs)` / `markBlocked(op, category)` | State updates (tx, recompute record `sync_state`). |
| `store.confirm(op, serverRow)` | One tx: delete op; `server_snapshot := serverRow`, `server_version := serverRow.version`, server timestamps adopted; `rebase(entityId)` — remaining ops re-overlay only their own fields (FR-019). |
| `store.resolveKeepMine(entityId, serverRow)` | Conflict only, called with a **freshly re-read** server row (Clarification Q4, FR-016a/016b). One tx: (1) **net-unchanged exclusion** against the *old* `server_snapshot` (data-model §3: drop every field whose net projected value equals the last confirmed value from all update payloads; delete update ops left empty; if no op remains → resolved, `synced`); (2) `server_snapshot := serverRow`; `server_version := serverRow.version`; remaining payloads otherwise unchanged (already field-scoped); (3) `rebase(entityId)`; (4) head op → `pending`. Sends stay version-guarded: a server change between re-read and write → 0 rows → blocked `conflict` again, all ops kept, repeatable. Archive head op: same, the archive is re-sent at the new version. If the re-read fails, nothing changes (stays blocked). |
| `store.resolveUseSaved(entityId, serverRow)` | Conflict only, called with a freshly re-read server row (FR-016b); caller has the user's confirmation. One tx: delete all ops of the record; `server_snapshot := serverRow`, `server_version := serverRow.version`; `rebase` (= serverRow). |
| `store.discard(entityId)` | Non-conflict blocked reasons. Delete all ops of the record; `rebase` (= `server_snapshot`), or delete the record if `server_version is null`. Caller must have the user's confirmation. |
| `store.status()` | `{ pending, inFlight, blocked, unsynchronized, paused }` — `unsynchronized = pending + inFlight + blocked` = `count(*) from outbox` (spec §Terms). Sign-out and every user-facing total use `unsynchronized`. |
| `store.resetInFlight()` | At open: `in_flight → pending`. |

All functions take the store handle opened for the current local account (not necessarily a
valid session — ADR-026); there is no global DB.

## Operation → request → outcome

`base` = local record `server_version` at send time. All requests carry the session JWT; RLS
scopes every row to the caller.

| Op | Request | Response | Outcome |
|---|---|---|---|
| create | `insert {id, …payload, last_op_id: op_id}` select row | 201 + row | confirm(row) |
| | | `23505` | `select by id` → row visible: confirm(row) · not visible: blocked `server_error` |
| update | `update {…payload (changed fields only), last_op_id: op_id} where id=:id and version=:base and archived_at is null` select row | 1 row | confirm(row) |
| | | 0 rows | `select by id` → `last_op_id = op_id`: confirm(row) · archived: blocked `archived_remotely` · version ≠ base: blocked `conflict` · none: blocked `not_found` |
| archive | `update {archived_at: now(), last_op_id: op_id} where id=:id and version=:base and archived_at is null` select row | 1 row | confirm(row) |
| | | 0 rows | `select by id` → `last_op_id = op_id` or already archived: confirm(row) · version ≠ base: blocked `conflict` · none: blocked `not_found` |
| pull | `select * ` per table (own rows) | rows | `applyPull` |

## Error classification (`services/sync/remote.ts`)

| Signal | Category | Class |
|---|---|---|
| postgrest `status: 0`, fetch abort after 15 s | `network` / `timeout` | temporary |
| 5xx, `PGRST` connection errors | `server_error` | temporary (backoff, no attempt limit) |
| 429 | `rate_limited` | temporary (honor `Retry-After`) |
| 401 | → `refreshSession()` once, retry once; refresh rejected → `auth_required` | pause sync only (D3 as revised by ADR-026): `store.pauseSync('auth_required')`; local use continues; indicator "Sign in again to sync"; no data deleted; never proof of deletion |
| `23514` check violation, `22xxx` data exception | `validation` | blocked |
| `42501` RLS rejection | `forbidden` | blocked |
| reconciliation outcomes above | `conflict` / `archived_remotely` / `not_found` | blocked |
| anything else (unclassified 4xx/unknown codes) | `unknown_error` | retried with server backoff; blocked after 5 attempts; never discarded |

Known behavior (spec §Limitations): an update that landed with a lost response, followed by
another device's change, reconciles as `conflict` (own `last_op_id` was overwritten). Keep mine
re-applies the same fields; no data lost.

## Sync loop

Triggers (Clarification Q5, FR-010/010a — foreground only): app open, `AppState` → `active`,
after each local save, retry timer while the app is open. On `AppState` → `background`/`inactive`
the timer is cancelled and no new run starts; an op already in flight may finish or be cut off by
the OS (safe: resent on next open). No background task exists.

```text
run():                      # one at a time (mutex); re-entrant calls set a "run again" flag
  if not syncGateOpen(store) or not foreground: return   # data-model §3 Sync gating:
      # current local account, server-accepted session of meta.owner_user_id, no pause reason
  loop:
    op = store.nextOps()[0]; if none: break
    markInFlight(op); outcome = send(op)
    confirmed → confirm; temporary → markRetry; permanent → markBlocked; auth → pause; break
    every send outcome → append sync_log (at, op_id, entity, kind, outcome category, http status;
    never payload or record fields) and, in __DEV__, console.log the same fields (FR-036)
  if outbox drained and online: pull both tables → applyPull
  publish status → TanStack Query invalidate ['persons'], ['occasions'], ['sync']
schedule next run at min(next_attempt_at) while pending ops exist (5 s / 10 s network probe)
```

`syncUntilIdle()` (used by sign-out Sync now): runs the loop ignoring backoff delays once per
eligible op, returns when no op is eligible; the caller then re-reads `status().unsynchronized`.

Guarantees: per-record FIFO (head op only), at most one request in flight, every send is
idempotent (create id + `last_op_id` + version guard), every update sends only the fields that
edit changed, confirmation and local apply (rebase) are one transaction.

### Requests in flight during sign-out, account switch or pause (implemented 2026-10-29)

Every result is written only through the store handle `s` the run started with, which is bound
to one account's database file — never through "the current store". In addition:

| Event while a request is in flight | Behavior | Test |
|---|---|---|
| Gate closes between the gate check and the request | gate re-checked after `markInFlight`; closed → op back to `pending`, no request | `syncEngine.test.ts` |
| Session switched to another account before the request left | create names `user_id = s.userId` → RLS `with check` rejects (`42501`); updates/archives match no row (RLS `using`); the result is dropped (next row) | `remote.test.ts`, `syncEngine.test.ts` |
| Sign-out / account switch / `stop()` while waiting for the response | response applied only if `store === s` **and** the session user is still `s.userId`; otherwise dropped, op back to `pending` in its own store (closed store → `resetInFlight` at next open), loop stops; resent idempotently after the same account signs in | `syncEngine.test.ts` |
| Pull answered after such a change | rows discarded, never written into any store | `syncEngine.test.ts`, `init-recovery.test.ts` (initial pull) |
| Sync paused (`auth_required`, `deletion_pending`, `account_deleted`) | a confirmed result is still recorded in its own store (it is the server's truth); the gate is re-checked before the next send, so nothing more is sent and the pause is kept — a response never clears a pause | `syncEngine.test.ts` |
| New store started while an old run is still busy | the old run ends without touching the new store; a fresh run starts for the new store | `syncEngine.test.ts` |

Residual: the identity check uses `store` identity + the stored session's user; a sign-out and
sign-in back to the **same** account within one request restarts the engine with a new store
object, so the old run's result is still dropped — provided every sign-out / switch path calls
`syncEngine.stop()` first. Wired 2026-10-29 (T033): layout unmount / store change,
`signOutAndClearCache`, `loadAccountStore` (account switch), account-deletion success (sync paused
`deletion_pending` before the call, which signs out inside); `account-switch.test.ts` checks the
order. T046/T067 must keep this for their new paths.

### Local access is not remote authorization (ADR-026)

Opening the current local account without a valid session (offline, expired or rejected) grants
local reads/writes only. Every remote call still needs the owner's own server-accepted session:
sync send/pull (engine gate: session user = store owner, no pause), first-time pull
(`initializeStore` checks before and after), account deletion (refused in local mode, FR-025).
After a rejection sync stays paused even if a session reappears, until re-authentication resumes
it (T037). Tests: `local-access-boundary.test.ts`.

Pull rule: the loop pulls when no head op is sendable and none is in flight — blocked records
(and ops queued behind them) do not hold the pull back. A closed gate without a pause (no usable
session yet) is probed every 10 s while foreground; a paused store gets no timer.
