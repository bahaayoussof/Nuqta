# Research: Offline-First App Experience (004)

Date: 2026-10-28. Method: repository inspection (code, migrations, ADRs, constitution,
`node_modules/expo/bundledNativeModules.json`, installed TanStack/postgrest versions). Nothing was
installed, built, or run against DEV. Items marked **verify** must be proven by the named task
before code depends on them.

## Baseline (what exists today)

| Fact | Source | Consequence |
|---|---|---|
| Expo SDK 57, RN 0.86, Hermes, TS strict | `package.json` | Expo-bundled native modules are the compatible versions |
| Supabase direct from client, PostgREST + RLS, no custom server; one Edge Function `delete-account` | `supabase/` | Sync protocol must work over PostgREST + RLS (or new SQL functions) |
| `persons`, `occasions`: `id uuid default gen_random_uuid()`, `user_id default auth.uid()`, `updated_at` via `moddatetime`, archive one-way in RLS (`using … archived_at is null`), no delete policy | migrations 0003–0007 | Client may supply `id`; a retried archive hits 0 rows; no hard deletes to sync |
| Repositories are the only Supabase callers; hooks use TanStack Query, `retry: false`, invalidate `['persons']`/`['occasions']` | `src/services/*`, `src/features/*` | Swap the repository's data source; hooks/screens change little |
| `getSession()` does a profile request on every app open; offline → throws `network` → guard shows the error/retry screen | `authRepository.ts:146`, `(app)/_layout.tsx` | Offline open is blocked today; must change (FR-004) |
| `handleBackendError` signs out + `removeQueries` on `invalid_session` | `routeGuard.ts:35` | Must not wipe offline data (D3) |
| Session stored in AsyncStorage by supabase-js | `supabaseClient.ts` | Session survives offline restarts already |
| Node v22.18.0 on the dev machine | `node --version` | `node:sqlite` is built in (unflagged since 22.13) — **verify** under Jest |
| `expo-sqlite ~57.0.4`, `expo-network ~57.0.2`, `expo-secure-store ~57.0.4` are the SDK 57 versions | `bundledNativeModules.json` | Version pins for any install |
| `@react-native-community/netinfo` exists in `node_modules` but not in `package.json`/lockfile | Glob + lockfile grep | Extraneous; not used |
| ADR-004: no sync engine in MVP; Constitution IX: offline sync engine out of scope unless a later spec approves | `specs/decisions.md`, constitution | Governance change required (spec D6) |

---

## R1 — Local persistence technology

**Decision**: `expo-sqlite` (~57.0.4), one database file per account.

**Rationale**: first-party Expo module matched to SDK 57 (no version risk); real transactions
(`withExclusiveTransactionAsync`) give atomic "record + outbox" writes (FR-007); SQL indexes keep
list/search fast at hundreds of rows; WAL journal survives process kill; one file per account makes
isolation and removal a file operation (FR-026/027/028). It was removed in 2026-10-12 only because
nothing used it then (cerebrum), not because it was rejected on merit.

**Alternatives considered**:

| Option | Why not |
|---|---|
| AsyncStorage (already installed) | No multi-key transaction → record and outbox can diverge on kill; whole-value rewrites; Android backend has a total-size cap. Fails FR-007. |
| TanStack Query persister + paused mutations | Needs 2 new packages; persists a serialized cache blob (no atomicity with the outbox); paused-mutation resume needs `setMutationDefaults` for every mutation and has no idempotency/conflict model; not durable across mid-write kills. Good for caching, not for a durable outbox. |
| WatermelonDB | New native dependency + its own sync protocol that expects custom pull/push endpoints (custom backend, Constitution IX). |
| PowerSync / ElectricSQL (Supabase-integrated sync services) | Best off-the-shelf sync, but adds an external service (cost, ops, data processor) and a large SDK; overkill for two small tables and a single-device policy. Revisit if multi-device merge is ever required. |
| RxDB, Realm | Heavy; Realm's device sync is deprecated; neither fits PostgREST/RLS without a custom layer. |
| `op-sqlite` | Faster, but third-party and not SDK-versioned; speed is not a constraint at this volume. |
| MMKV | Key–value, no multi-key transactions. |

## R2 — Data model and read path

**Decision**: local tables mirror server columns + sync metadata (`data-model.md`). The UI reads
only the local DB. Repositories keep their public functions; their bodies read/write SQLite. TanStack
Query stays the query/mutation lifecycle owner (loading, invalidation), with `networkMode:
'always'` for local queries so it never pauses them offline.

**Rationale**: smallest change to hooks/screens (Constitution VIII layering kept: UI → hooks →
repository → local store / sync → Supabase). One source of truth for the UI avoids "cache vs
server" merge logic in components.

**Alternative**: keep reading Supabase online and fall back to local offline — two read paths,
inconsistent ordering/search, harder tests. Rejected.

## R3 — Transaction boundaries and atomic local writes

**Decision**: every user action = one exclusive SQLite transaction that (1) validates (Zod, before
the transaction), (2) writes the record row with `sync_state = 'pending'`, (3) inserts one outbox
row. Sync applying a server result = one transaction that deletes the confirmed outbox row and
updates the record (FR-013/019). Initialization = one transaction (R9). Schema migration = one
transaction per step (R10).

**Rationale**: SQLite DDL and DML are transactional; WAL mode + `synchronous=FULL` on the outbox DB
makes a committed save durable across power loss (FR-007, SC-003). Cost of `FULL` is irrelevant at
human write rates.

## R4 — Durable outbox (pending operations)

**Decision**: table `outbox` with `seq INTEGER PRIMARY KEY AUTOINCREMENT` (order, never device
time), `op_id` (UUID v4 from `expo-crypto.randomUUID()`, already installed), `entity`
(`person`/`occasion`), `entity_id`, `kind` (`create`/`update`/`archive`), `payload` (create: all
editable columns; **update: only the fields that edit changed**; archive: `{}`), `state`
(`pending`/`in_flight`/`blocked`), `attempts`, `next_attempt_at`, `last_error` (category only),
`created_at`. No coalescing of operations in this release.

**Field-scoped updates (analysis H1/H2, 2026-10-28)**: a full-row update payload replays the
user's stale copy of untouched fields whenever it is sent after a newer server version was
adopted (queued edits after Keep mine; repeated conflicts). Field-scoped payloads plus the
projection invariant (local record = server snapshot + all queued ops, rebased in every tx;
data-model §2) make that impossible by construction, and keep version guards unchanged.
Alternative rejected: rewriting all queued payloads on Keep mine (more code, and still wrong for
payloads captured before the conflict was known).

**Net-unchanged exclusion at Keep mine (user decision, option b)**: a field edited and edited back
appears in queued payloads but has no net local change; Keep mine drops it from every queued
update (data-model §3), so the server's newer value survives. Only at Keep mine time — normal
syncing still sends each edit as recorded (each one is a real intermediate change).

**Rationale**: AUTOINCREMENT gives a strictly increasing order independent of the device clock
(edge case "clock wrong"). Keeping every operation (no squash) keeps idempotency simple: each op
has one id and one server effect.

**Alternatives**: squashing create+edit into one create (fewer requests; more logic, and a
half-sent squash is harder to reason about) — `ponytail:` deferred until queues are measured large.

## R5 — Synchronization protocol and server API

**Decision**: keep PostgREST + RLS; no Edge Function, no new endpoint. Update requests send only
the op's field-scoped payload (R4). Add to `persons` and
`occasions` two columns: `version bigint not null default 1` (incremented by trigger on every
update) and `last_op_id uuid null` (set by the client on every insert/update). Operations
(`contracts/sync-protocol.md`):

- **create**: `insert {id, …, last_op_id}` with the client-generated `id`. Success → confirmed.
  Unique violation `23505` on the primary key → read the row by `id`: visible to this user → it is
  this record's own earlier insert (later ops of the record are never sent before the create is
  confirmed) → confirmed (lost response); not visible → blocked `server_error` (id collision with
  another account; practically impossible with UUID v4).
- **update**: `update {…, last_op_id: op_id} where id = :id and version = :base_version and
  archived_at is null` returning the row. 1 row → confirmed. 0 rows → read the row: `last_op_id =
  op_id` → confirmed (lost response); archived → blocked `archived_remotely`; `version` differs →
  blocked `conflict` (D1); missing → blocked `not_found`.
- **archive**: `update {archived_at: now(), last_op_id: op_id} where id = :id and version =
  :base_version and archived_at is null`. 0 rows → read: `last_op_id = op_id` → confirmed;
  archived by someone else → confirmed as "already archived" (same end state, no conflict prompt);
  version differs but active → blocked `conflict`.
- **pull**: `select` all own rows of each table (active + archived); see R8.

`base_version` is read from the local record's `server_version` at send time (not at enqueue time),
because ops of one record are sent strictly one after another and each confirmation updates
`server_version`.

**Rationale**: the two columns are the minimum that gives exactly-once effects (`last_op_id`
proves "our write already landed") and stale-change detection (`version`) over plain PostgREST, so
RLS stays the only authorization layer and the existing policies keep their meaning. `updated_at`
is not used as the version: timestamp text round-trips and equal-microsecond updates make it a
fragile comparison key.

**Alternatives considered**:

| Option | Trade-off |
|---|---|
| Idempotency-key table `sync_operations(op_id pk, user_id, result)` + one `security invoker` SQL function per op kind, called via RPC | Strongest (records every op, can return the original result), single DB transaction per op. Costs 6 plpgsql functions + a table + its RLS + tests, and moves validation into SQL functions. Upgrade path if ops ever span several rows (Transactions with balances still derived, so not needed now). |
| `upsert … on conflict do nothing` for create | Same effect as insert + `23505` handling; insert is clearer and keeps the insert policy path. |
| Last-write-wins without version | Silently overwrites another device (violates D1/FR-034). |
| `updated_at` as optimistic-lock key | Fragile equality on timestamps (above). |

**verify** (task: live suite): RLS insert policy accepts a client `id`; `23505` is returned (not a
`42501`) for a duplicate own id; `select` after `23505` sees the row; trigger increments `version`;
update with stale `version` returns 0 rows with status 200.

## R6 — Idempotency, retries, ordering

**Decision**:

- **Ordering**: per record strictly FIFO by `seq`; across records independent. The sync loop picks,
  per `entity_id`, its lowest-`seq` op; if that op is `blocked`, the record's later ops wait;
  other records continue (FR-011, FR-015). One op in flight at a time (simple, and volume is small).
  `ponytail:` single in-flight op; parallelize per record if SC-004 is missed.
- **Cross-record dependencies**: none exist today (persons and occasions are independent).
  Transactions (future) will reference persons/occasions; that spec adds a `depends_on_entity` rule
  ("wait until the referenced record's create is confirmed"). Recorded, not built.
  > **Specified 2026-12-03 by `specs/006-transactions-sync/spec.md` FR-021–021d** (moved from 005
  > by the 2026-12-03 split): a transaction change
  > waits (pending, no attempt, no back-off, never blocked by waiting) until its person and optional
  > occasion are confirmed; only that transaction's later changes wait; all other records keep
  > syncing.
- **Retries**: `network`/timeout → retry in 5 s, then every 10 s while the app is in the
  foreground (cheap: fails fast offline) — this is also the connectivity probe (R7). `server_error`
  (5xx)/`429` → exponential 5 s · 2ⁿ capped at 5 min, honoring `Retry-After`. Never blocks, no
  attempt limit. Unclassified responses → `unknown_error`: same backoff, blocked after 5 attempts
  (never discarded) — a distinct category so real 5xx can never be blocked (analysis M5).
- **In-flight on kill**: an op left `in_flight` at app start is reset to `pending`; resending is safe
  by R5.
- **Timeouts**: Supabase client gets a `fetch` wrapper with a 15 s abort (FR-018); a timeout is a
  `network`-class failure with unknown effect → R5 reconciliation covers both outcomes.

## R7 — Detecting connectivity

**Decision** (foreground-only confirmed by Clarification Q5): no connectivity library and no
background task. Sync is triggered on app start, on `AppState` → `active`,
after each local save, and by the retry timer while pending ops exist (R6: 5 s, then every 10 s
after network failures). "Offline" in the UI = last attempt failed with `network`.

**Rationale**: a network-state API reports interface state, not reachability of Supabase (captive
portals, DNS), so the real request is the only reliable probe anyway. The 10 s probe interval meets
SC-004 (sync starts ≤ 10 s after connectivity returns). Zero new dependency. Ceiling: the probe only
runs while pending ops exist — with nothing pending, "offline" is only noticed on the next
pull/save, which is acceptable because nothing needs sending.

**Alternative**: `expo-network` `addNetworkStateListener` (SDK-bundled ~57.0.2) for an immediate
trigger and an "offline" banner before any request. Add if device testing shows the 10 s probe is
noticeable or battery-relevant. `@react-native-community/netinfo` rejected (extraneous today, not
Expo-first-party).

## R8 — Initial load and subsequent refresh

**Decision**: pull = full select of both tables (own rows, active + archived). Apply rule per server
row: if the local record has any outbox op → leave the local row and its `server_version` untouched
(a conflict must surface on send, FR-034, not be masked by the pull); else upsert the server row and
set `server_version = version`, `sync_state = 'synced'`. Server rows never disappear (no hard
deletes) except via account deletion, so no tombstones are needed. Pull runs after initialization,
on app open (online), and after the outbox drains.

**Rationale**: hundreds of rows → full pull is a few KB; avoids an incremental cursor and its clock
pitfalls. `ponytail:` full pull; switch to `updated_at > cursor` paging when an account exceeds ~2 000
rows.

## R9 — Initialization and interrupted initialization

**Decision**: after sign-in, `openAccountStore(userId)` opens/creates `nuqta-<userId>.db`, runs
migrations (R10), then — only if `meta.initialized_at` is null — fetches both tables **before**
opening the write transaction, then writes all rows and sets `meta.initialized_at` in one
transaction. Killed or failed at any point → no `initialized_at` → next open repeats from scratch
(rows are upserted, so a retry is idempotent). The `(app)` guard gains a state `initializing` /
`init_failed` (online retry) / `init_needs_connection` (offline).

## R10 — Local schema migrations

**Decision**: `PRAGMA user_version` holds the schema version; an ordered array of SQL migration
steps in code; each step runs in its own exclusive transaction with `user_version` bumped inside
the same transaction. Failure → transaction rolls back, old schema and data untouched, app shows
recovery screen (retry; and "rebuild from server" only if the outbox is empty, FR-032). Never drop
the outbox table in a migration; outbox payload changes must be migrated, not discarded.
Migrations are tested by opening a fixture DB at every previous version.

## R11 — Authentication, offline open, expiry

**Decision**:

*Revised 2026-10-29 by ADR-026 (local-first usage with sync gating); the 2026-10-28 "session
lock" design is superseded.*

- **Offline open**: `(app)` guard decides from local facts: a current local account
  (`nuqta.activeLocalAccount`) whose store is initialized → enter app, **with or without a valid
  session**. The server session check (profile request) runs in the background when online; it
  never blocks an initialized account.
- **Why a third key**: supabase-js may remove the stored session itself when a refresh is rejected
  (`getSession()` also calls `signOut()` locally, `authRepository.ts:166-176`), so the session
  cannot identify the current local account after a rejection. Alternatives (keeping the rejected
  session, listing DB files with `expo-file-system`) are respectively unreliable and a new
  dependency.
- **Identity offline**: the user id selects the local DB only. The server never trusts it (RLS on
  every sync request, FR-030).
- **Expiry**: supabase-js auto-refresh continues when online. A sync request answered 401 → one
  `refreshSession()` → retry once. Refresh rejected → `pauseSync('auth_required')` (D3 as
  revised), outbox kept, **local use continues**, indicator "Sign in again to sync";
  `handleBackendError` changes from "sign out + wipe" to "pause sync" for initialized accounts.
  Never deletes data, never treated as deletion.
- **Re-sign-in**: same account → `resumeSync`, resume from the first unconfirmed op (incl. ops made
  while paused). Different account → it becomes current; the old store becomes inactive
  (`nuqta.lockedStores`), untouched; stores never mix and no queue is reassigned.
- **App-open rejection path (analysis M2)**: the local session clear in `getSession()` is only a
  sync pause; it never calls `removeAccountStore` and does not close the current local account.
- **Welcome notice (FR-017b)**: the device-level list `nuqta.lockedStores` (user ids, AsyncStorage,
  never rendered) now lists **inactive** stores and drives the generic notice on Welcome.
- **Store rediscovery (IR-1)**: the two AsyncStorage keys are the only index of store files;
  expo-sqlite has no directory listing. If they are lost, files stay untouched and reappear when
  their account signs in. **Selected 2026-10-29 (planning level)**: `expo-file-system` (seen as
  `~57.0.7` in `node_modules` as a dependency of `expo`, version from
  `node_modules/expo/package.json`) for a read-only scan of `nuqta-<uuid>.db` (data-model §3 IR-1).
  Adding it as a direct dependency stays gated (T068); its listing API, the expo-sqlite directory
  path on Android and Jest mocking are **unverified**. Alternative: a registry SQLite file —
  rejected for now (a second kind of DB file outside ADR-023).
- **Inactive-data removal (FR-017e, ADR-026 amendment)**: list entries gain `inactiveSince` so the
  removal screen can label each store by date. Alternatives rejected: showing the other account's
  email (exposes another account's identity), ordinal labels only (not identifiable for the user),
  reading a date from the inactive DB (opens another account's store). Not offered on Welcome
  (FR-017b forbids an account count before authentication). Alternatives rejected: listing the SQLite directory (needs `expo-file-system`,
  a new dependency outside P2); a separate device-level SQLite registry file (a second kind of DB
  file outside ADR-023's "one file per account"). Requires the architecture-draft allowance
  (governance-drafts §6; applied to `specs/architecture.md` 2026-10-28).
- **Open gap RB-1b (blocks final release)**: data of an account deleted elsewhere stays usable with
  sync paused (`auth_required`) indefinitely and is removable by user sign-out (D2) or, once
  inactive, by "Remove saved data from another account" (FR-017e). The
  deletion record (R18) does not cover it — this device holds no request for that deletion.

## R12 — Sign-out, account switching, account deletion

**Decision**: per D2 — user sign-out counts **all** outbox rows (pending + in_flight + blocked).
`0` → removal sequence. `> 0` → dialog (Sync now / Cancel / Delete and sign out + second
confirmation); Sync now = `syncUntilIdle()` then re-count; any remainder → dialog again, never
proceeds (contracts/ui-states.md). **Revised 2026-10-29 (local-first alignment)**: the dialog also
offers Sign out and keep on this device (`deactivateCurrentStore`: store inactive, nothing removed,
removable later via FR-017e), so a sign-out never forces losing unsynchronized changes. With sync
paused, Sync now cannot confirm anything, so Sign out and keep or Delete and sign out proceed.
**Final planning decisions 2026-10-29**: the `0` case no longer removes at once — it asks Sign out
and keep or Remove from this device and sign out (removal only on that explicit choice). Account deletion (online only, existing Edge Function, ADR-025) → on
confirmed success, `account_deleted` and the user's keep/remove choice; the removal sequence runs
only after "Remove" is confirmed (ADR-026). The current local account is kept in
`nuqta.activeLocalAccount` (ADR-026), because a rejected session can no longer identify it.

**Removal sequence and interruption (analysis M4)**: durable marker in AsyncStorage
(`nuqta.pendingStoreRemoval`) written **before** deleting, completed at every app start before any
store opens (data-model §3). Rationale: the marker cannot live in the DB being deleted; deleting
first then signing out (no marker) would leave a signed-in session with a re-initialized store
after a crash, and signing out first would leave the confirmed-for-deletion file on the device.
The former residual (a crash after the server confirmed account deletion but before the marker
write) is resolved by R18: the deletion request is recorded locally **before** the request, so
the store is deletion-pending and its outcome is reconciled at next start.

## R13 — Data protection and isolation

**Decision (D4 approved 2026-10-28, Option A)**: OS-level protection only — DB files in the app's
private SQLite directory (expo-sqlite default), protected by the app sandbox and device file-based
encryption. No SQLCipher, no new encryption dependency. Additionally:

- **Backup / device-transfer exclusion (FR-029a)**: Android Auto Backup (cloud) and
  device-to-device transfer must not include the account DB files (`nuqta-*.db`, `-wal`, `-shm`).
  **verify** (static read, no build): what the Expo 57 prebuild template sets for
  `android:allowBackup` / `fullBackupContent` / `dataExtractionRules`; then exclude via `app.json`
  config (or a config plugin if Expo exposes no option) — never hand-edit `android/` (CNG). Both
  `fullBackupContent` (Android ≤ 11) and `dataExtractionRules` (`cloud-backup` + `device-transfer`,
  Android 12+) are needed.
- **Release not debuggable (FR-029b)**: **verify** the EAS/Gradle release variant has
  `debuggable=false` (no `run-as`), by reading the generated manifest of a release build — needs a
  build → gated.
- No record content in logs or the sync log (FR-029/036); per-account files (FR-026). Code-level
  guard: every store API takes the `AccountStore` handle opened for the session's user; there is no
  global DB handle to misuse.

**Known limitations (accepted)**: rooted/compromised device can read the DB; session tokens stay in
AsyncStorage unchanged (documented separately in `specs/security.md` per governance draft §6).

**Rejected for this release**: SQLCipher (`expo-sqlite` `useSQLCipher`) + key in
`expo-secure-store` — does not stop root, adds a key-loss path that destroys unsynced changes, needs
two dependencies + rebuild; SDK 57 SQLCipher support unverified.

## R14 — Observability and recovery

**Decision**: local `sync_log` table (ring buffer, last 200 entries: time, `op_id`, entity type,
kind, outcome category, HTTP status) — no field values. `__DEV__` console logs with the same fields.
Needs-attention screen shows blocked ops; a developer-only "export sync log" is out of scope.
Recovery procedures are in `quickstart.md` §Recovery.

## R15 — Testing strategy

**Decision** (details in `testing-plan.md`):

- Sync engine + local store logic is written against a 4-method DB interface that `expo-sqlite`'s
  `SQLiteDatabase` already satisfies (`execAsync`, `runAsync`, `getAllAsync`,
  `withExclusiveTransactionAsync`). Tests pass an adapter over Node's built-in `node:sqlite` → real
  SQL, real transactions, no new dependency. **verify** (spike task): `require('node:sqlite')` under
  the `jest-expo` preset and under `jest.integration.config.js`. Fallback order: (a) run these suites
  in the Node integration config; (b) in-memory fake (loses SQL realism); (c) `better-sqlite3` dev
  dependency (approval needed).
  **Spike result (T004, 2026-10-29)**: PASS. Node v22.18.0; `tests/helpers/nodeSqliteDb.ts` +
  `tests/unit/local/nodeSqliteSpike.test.ts` pass under `npm test -- tests/unit/local` (jest-expo)
  and `npx jest --config jest.integration.config.js --testMatch "**/tests/unit/local/nodeSqliteSpike.test.ts"`.
  Only an `ExperimentalWarning: SQLite is an experimental feature` is printed. No fallback needed.
- Server behavior: extend the existing fake backends (`tests/helpers/fake*Backend.ts`) with
  client ids, `23505`, `version`, `last_op_id`, and fault injection "apply then drop response".
- Live: extend `tests/integration/{persons,occasions}/rls-isolation.test.ts` with the R5 verify list.
- Device: quickstart offline walkthrough on `Nuqta_API_34` (airplane mode, force-stop).

## R18 — Account-deletion outcome after an interruption (RB-1a, ADR-025)

**Problem (verified in code)**: `authRepository.deleteAccount()` maps a dropped connection to
`network` and any `401` to `invalid_session`; `delete-account` answers `401` both for a bad token
and for a user that no longer exists (`admin.auth.getUser(token)` fails). After a lost response
the client therefore cannot tell "deleted" from "session problem", and after deletion its session
cannot be refreshed.

**Decision**: durable server record `public.account_deletions` (data-model §1b) plus a `status`
operation on the existing `delete-account` function (contracts/backend-api.md §B5).

- **Evidence**: `user_id references auth.users on delete set null` — Postgres nulls it in the
  transaction that deletes the user, so "account gone" is recorded atomically with the deletion.
  Status is derived from that, never from a separately written flag. Same FK pattern as
  `profiles.id references auth.users on delete cascade` (0001).
- **Creation is authenticated**: only `delete` (user JWT validated by the auth server) inserts a
  row, bound to the verified caller; a foreign or completed `request_id` → `409`.
- **Status needs no session but needs proof of possession**: the client keeps a 32-byte random
  secret; only its SHA-256 is stored. `request_id` alone proves nothing; a wrong secret or unknown
  id gives the same `unknown` answer (no oracle); 128+256 bits make guessing infeasible, so no
  rate limiting is required (optional later).
- **Idempotent**: `insert … on conflict do nothing` + caller check; `deleteUser` runs only while
  the bound user still exists.
- **Conservative client**: only `200` or `completed` mean deleted; only `not_completed` or a
  nothing else means not deleted (same-account sign-in does not, 2026-11-02); everything else keeps `deletion_pending`
  (sync paused, local use continues — ADR-026). A confirmed deletion leads to `account_deleted`
  and the user's keep/remove choice, not to automatic removal.
- **No new dependency**: `expo-crypto` already exports `randomUUID`, `getRandomBytes`,
  `digestStringAsync` (checked in `node_modules/expo-crypto/build/Crypto.d.ts`).

**Alternatives rejected**:

| Option | Why not |
|---|---|
| Re-call `delete` with the old access token, which the function verifies itself | Works only while the token is valid (~1 h); after expiry the outcome is unknowable |
| `request_id` alone as the status key | Bearer value leaks through logs/screens; anyone holding it learns the outcome |
| Status column updated after `deleteUser` | A crash between the Auth delete and the update loses the evidence; the FK makes it atomic |
| Storing email / user id after deletion | Personal data after deletion (ADR-016); the FK nulls the id |
| A separate status Edge Function | One more deployed function for the same contract; one function with two operations is enough |

**Verify (gated, live)**: G11–G17 (backend-api.md), especially that `admin.deleteUser` performs a
hard delete that fires `on delete set null` (G12), and the Edge Function gateway accepting the
anon key for `status` (G16).

## R16 — New dependencies

| Package | Version | Need | Status |
|---|---|---|---|
| `expo-sqlite` | ~57.0.4 (SDK 57 bundled) | R1 | required; ADR + approval (D6) |
| `expo-network` | ~57.0.2 | R7 alternative | not planned |
| `expo-secure-store` | ~57.0.4 | rejected option D4-B | not used |
| `expo-background-task` | — | rejected option Q5-B | not used (foreground-only sync) |

**`expo-sqlite` compatibility status (P2: approved in principle, not installed)**: version pin
verified statically (SDK 57 `bundledNativeModules.json`). Unverified until gated tasks: install
result and lockfile side effects (T005; cerebrum: `expo-modules-core` nesting risk), config-plugin
diff in `app.json`, API names used here (`openDatabaseAsync`, `withExclusiveTransactionAsync`,
`deleteDatabaseAsync`) against the installed typings, native build on `Nuqta_API_34` (T051), WAL +
`synchronous=FULL` behavior on device, on-device file path for quickstart §5.

Install command when approved: `npx expo install expo-sqlite` (adds the config plugin if needed;
requires a dev-client rebuild because it is native).

## R17 — Product decisions (spec §Clarifications, 2026-10-28)

| Decision | Answer | Where applied |
|---|---|---|
| D1 conflict policy | blocked until Keep mine / Use saved version; revalidate before writing | R5, sync-protocol `resolveKeepMine` |
| Q4 Keep mine scope | changed fields only, local wins same-field, guarded write | sync-protocol, data-model §3 |
| D2 sign-out | count + Sync now / Cancel / Delete-and-sign-out + 2nd confirmation | R12, ui-states |
| D3 session rejected (revised by ADR-026; Q3 lock superseded) | sync paused, local use continues, same-account sign-in resumes | R11, data-model §3 Sync gating, ui-states indicator |
| ADR-026 local-first usage with sync gating | local access never locked; only sync gated; confirmed deletion → keep/remove | R11, R18, data-model §3 |
| D4 encryption | OS-level only + backup/transfer exclusion + non-debuggable release | R13 |
| D5 offline duration | no app limit | — |
| Q5 background sync | foreground only, no dependency | R6/R7, sync-protocol triggers |
| D6 governance | text approved ([governance-drafts.md](governance-drafts.md)), applied 2026-10-28 | T001–T003 done |
| RB-1a deletion on this device | durable `account_deletions` record + status check; uncertain = sync paused | R18, ADR-025, ADR-026 |
| RB-1b deletion elsewhere | open, blocks final release | spec §Limitations |
