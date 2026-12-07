# Data Model: Offline-First (004)

Two halves: the **server** additions (one migration on existing tables) and the **local**
per-account database. Field rationale: [research.md](research.md) R1–R10.

## 1. Server additions (migration `0008_sync_versioning.sql`)

Applied to `public.persons` and `public.occasions` identically. Additive only; existing rows get
`version = 1`, `last_op_id = null`. RLS policies are **unchanged** (row-level, so the new columns
inherit owner isolation).

| Column | Type | Rule |
|---|---|---|
| `version` | `bigint not null default 1` | Trigger `before update`: `new.version := old.version + 1`. Clients cannot set it (trigger overwrites any client value). |
| `last_op_id` | `uuid null` | Set by the client on every insert/update to the operation's `op_id`. Informational for reconciliation only; never used for authorization. |

Trigger function `public.bump_version()` (`security invoker`, `set search_path = ''`), one trigger
per table, ordered so `moddatetime` keeps working (both are `before update`, independent columns).

Client-supplied `id` on insert: allowed by the existing insert policies (they check `user_id` and
`archived_at` only). **verify** in the live suite (research R5).

Not added: no idempotency table, no RPC functions, no delete policy (archive stays one-way).

### Server migration strategy

- New file `supabase/migrations/0008_sync_versioning.sql`; 0001–0007 untouched.
- Backward compatible with the currently installed app build: old clients do not send
  `last_op_id`/`version` and keep working (columns have defaults; trigger is transparent).
- Applied to DEV only in a gated task after the user approves; verified with catalog reads +
  md5 of existing rows (003 T043 pattern) — no `execute_sql` impersonation (user preference).
- Rollback (if needed before any client depends on it): `drop trigger …; drop function …; alter
  table … drop column version, drop column last_op_id;` — written into the task, not executed.

## 1b. Server: account-deletion record (migration `0009_account_deletions.sql`, ADR-025)

Durable evidence of a deletion **started on this device** (RB-1a). Written and read only by the
`delete-account` Edge Function (service role); clients never touch the table.

```sql
create table public.account_deletions (
  request_id    uuid primary key,              -- client-generated before the request
  user_id       uuid null references auth.users (id) on delete set null,
  verifier_hash text not null,                 -- hex SHA-256 of the client's status secret
  requested_at  timestamptz not null default now(),
  completed_at  timestamptz null               -- informational; set after deleteUser succeeds
);
alter table public.account_deletions enable row level security;   -- no policies at all
revoke all on public.account_deletions from anon, authenticated;
```

| Rule | Why |
|---|---|
| `user_id` is the verified caller at insert; the FK sets it to `null` **in the same database transaction** that deletes `auth.users` | `user_id is null` = the account no longer exists = deletion completed. This evidence cannot be lost between "user deleted" and "record updated" (no separate write) |
| Status is **derived**: `user_id is null` → `completed`; `user_id is not null` → `not_completed` (account still exists) | No status column can disagree with reality; `completed_at` is display only |
| No FK cascade delete, no email, no name, no profile data | The row survives the account and holds no personal data (ADR-016 compatible) |
| RLS on, no policies, privileges revoked | Only the service role (inside the Edge Function) can read or write it |
| `verifier_hash` = SHA-256 of a 32-byte random secret that only the client holds | Status reads need the secret, not a session; `request_id` alone reveals nothing |

Retention: no purge in this release (open decision RET-1, spec §Limitations). Purging is safe
for correctness because the client never treats a missing record as proof of anything (§3).

## 2. Local database (one file per account)

File: `nuqta-<auth user id>.db` in the app's private SQLite directory. Pragmas at open:
`journal_mode = WAL`, `synchronous = FULL`, `foreign_keys = ON`.

### `persons` / `occasions`

Same columns as the server row (persons: `id, name, phone, relationship, notes, archived_at,
created_at, updated_at`; occasions: `id, title, type, occasion_date, notes, archived_at,
created_at, updated_at`) plus:

| Column | Type | Meaning |
|---|---|---|
| `server_version` | `integer null` | Server `version` last confirmed for this row; `null` = never created on the server |
| `sync_state` | `text not null` | `synced` / `pending` / `blocked` — derived cache of the outbox for fast list markers; updated in the same transaction as the outbox |
| `server_snapshot` | `text null` | JSON of the last server-confirmed row (editable fields + `archived_at`); base of the projection invariant below; used by "discard change" (FR-016) and D1 "show both values". Locally changed fields = union of the record's update-op payload keys whose net projected value differs from this snapshot (FR-016a) |

Indexes: `(archived_at)`; occasions `(occasion_date desc, created_at desc)` (list order FR-010 of
003). Local `created_at`/`updated_at` for a not-yet-synced record = device time; replaced by server
values on confirmation (FR-019).

**Projection invariant (every transaction that touches a record)**: the record's editable fields
and `archived_at` = `server_snapshot` (or `{}` for a never-confirmed create) overlaid with the
payloads of **all** its outbox ops in `seq` order (update: its fields; archive: `archived_at` set).
`rebase(entityId)` recomputes this inside the transaction. Because update payloads hold only their
own changed fields, rebasing onto a newer snapshot can never re-introduce a stale untouched value.

### `outbox`

| Column | Type | Meaning |
|---|---|---|
| `seq` | `integer primary key autoincrement` | Order of creation; never reused |
| `op_id` | `text not null unique` | UUID v4, idempotency key, sent as `last_op_id` |
| `entity` | `text not null` | `person` / `occasion` |
| `entity_id` | `text not null` | Record id (client-generated UUID for creates) |
| `kind` | `text not null` | `create` / `update` / `archive` |
| `payload` | `text not null` | JSON. create: all editable columns. update: **only the fields this edit changed** (diff of the edited values against the record's local values just before the edit; an edit with an empty diff records no op). archive: `{}` |
| `state` | `text not null` | `pending` / `in_flight` / `blocked` |
| `attempts` | `integer not null default 0` | Sent attempts |
| `next_attempt_at` | `integer not null` | Epoch ms; backoff (research R6) |
| `last_error` | `text null` | Category: `network`, `timeout`, `server_error`, `rate_limited`, `validation`, `forbidden`, `conflict`, `archived_remotely`, `not_found`, `auth_required` |
| `created_at` | `integer not null` | Epoch ms, display only (never ordering) |

Index: `(entity_id, seq)`.

### `meta` (single row)

| Column | Meaning |
|---|---|
| `owner_user_id` | Must equal the session's user id at open; mismatch → refuse to open (defense in depth for FR-026) |
| `initialized_at` | Null until the initial pull transaction committed (FR-002/003) |
| `last_pull_at` | Epoch ms of last successful pull |
| `sync_paused_reason` | `null` / `auth_required` / `deletion_pending` / `account_deleted` — the sync gate (§3 Sync gating). Never restricts local read/write. `account_deleted` is permanent |
| `deletion_request_id` | `null`, or the `request_id` of an account deletion started on this device (§3 Account deletion). Non-null ⇒ `sync_paused_reason = 'deletion_pending'`; local use continues |
| `account_deleted_at` | `null`, or epoch ms when this device confirmed the account's deletion (kept data, local-only) |
| `deletion_secret` | 32 random bytes (hex) from `expo-crypto` `getRandomBytes`; its SHA-256 is sent as the verifier. Never logged, never sent except to the status check |
| `deletion_requested_at` | Epoch ms when the user confirmed deletion (display/diagnosis only) |
| `profile_json` | Cached profile (`id, email, display_name, locale, theme, currency, created_at, updated_at`) — written at initialization and after each successful online session check (FR-037); shown offline |

Schema version: `PRAGMA user_version`.

### `sync_log` (ring buffer, 200 rows)

`id integer pk autoincrement, at integer, op_id text, entity text, kind text, outcome text,
http_status integer` — no field values (FR-036, privacy).

## 3. State transitions

### Outbox operation

```text
            enqueue (local save tx)
                    │
                    ▼
   ┌────────── pending ◄──────────────┐
   │   pick      │                    │ temporary failure (network, timeout, 5xx, 429)
   │             ▼                    │ → attempts+1, next_attempt_at = backoff
   │         in_flight ───────────────┘
   │             │ ├── confirmed / proven applied ──► deleted (tx: delete op; snapshot/version := server row; rebase)
   │             │ └── permanent failure ──► blocked(reason)
   │  app start: in_flight → pending (resend is safe)
   │
   blocked(validation) ──► user edits record → edit's changed fields merged into the head op
                                            payload (new values win); pending; rebase
   blocked(conflict)   ──► "keep mine" → re-read server row S (failure → stays blocked, nothing
                                            changed); tx: (1) net-unchanged exclusion (below) against
                                            the OLD snapshot; (2) snapshot := S, server_version :=
                                            S.version; (3) rebase; (4) head op pending;
                                            guarded send (version moved again → blocked conflict
                                            again; repeatable, payloads still field-scoped)
                       ──► "use saved version" (confirmed) → re-read S (failure → stays blocked);
                                            tx: delete all ops of the record, snapshot :=
                                            S, record := S
   blocked(other)      ──► discard (confirmed) → delete all ops of the record; record :=
                                            server_snapshot (or deleted if never created)
   auth_required pauses the whole queue (meta.sync_paused_reason), ops stay pending
```

> **Amended 2026-12-03 by `specs/006-transactions-sync/spec.md` FR-022–022f** (moved from 005 by
> the 2026-12-03 split): "discard" of a
> never-created person/occasion with dependent transactions becomes a cascade discard (every
> dependent never confirmed; distinct confirmation; one transaction) or is refused (any dependent
> confirmed). A transaction op may also be *waiting* on a dependency (006 FR-021): pending, not
> picked, no attempt counted.

### Record `sync_state`

`synced` ⇄ `pending` (has ≥1 non-blocked op, none blocked) → `blocked` (its head op is blocked).
Recomputed for the record inside every transaction that touches its ops, together with `rebase`.

"Unsynchronized changes" (spec §Terms) = `count(*) from outbox` (pending + in_flight + blocked).

### Account store lifecycle

```text
none ─sign-in─► opened(uninitialized) ─initial pull tx─► initialized ─sign-out (D2) / account deleted─► file deleted
                    ▲     │ interrupted: stays uninitialized, retried next open
                    └─────┘
initialized ─session rejected / expired (D3)─► sync paused (auth_required; local use continues)
                                                  ─same user signs in─► initialized (sync resumes)
initialized ─another account signs in─► inactive (not shown, not synced; file untouched)
                                                  ─its own account signs in─► initialized
never deleted automatically (ADR-026)
```

**Keep mine net-unchanged exclusion (user decision 2026-10-28, option b)** — step (1) above, in
the same transaction, before the snapshot is replaced:

1. `touched` = union of the keys of the record's update-op payloads (create ops never conflict).
2. For each field `f` in `touched`: `net(f)` = value of `f` in the current projected record (old
   snapshot + all ops). If `net(f)` equals `old_snapshot[f]` → remove `f` from **every** update-op
   payload of the record.
3. An update op whose payload becomes empty is deleted (it no longer changes anything); archive ops
   and ops with remaining fields are kept in their `seq` order.
4. If no op remains for the record, the conflict is resolved with nothing to send: snapshot := S,
   rebase, `sync_state = 'synced'`.

Then steps (2)–(4) run as before. Effect: a field changed and changed back keeps the server's
(newer) value; every other changed field and every later queued edit is preserved; version guards
are unchanged. Equality is by JSON value (`null` = `null`; strings compared exactly, as stored after
schema trimming).

### Sync gating and the current local account (ADR-026)

- **Current local account**: AsyncStorage key `nuqta.activeLocalAccount` = the user id whose store
  the app opens. Set when an account signs in and its store opens; cleared only when that store
  becomes inactive (Sign out and keep) or is removed on an explicit user choice (sign-out removal,
  "Remove from this device"). The app opens this store **without needing a
  valid session** (`meta.owner_user_id` must match). Missing/corrupt key → no current store (the
  app shows Welcome; data untouched).
- **Local read/write** is allowed for the current local account in every sync state.
- **Sync gate** — the engine sends or pulls only when **all** hold: the store is the current local
  account; the session's user id equals `meta.owner_user_id` and the server accepts it;
  `meta.sync_paused_reason` is `null`.
  - `auth_required`: set on a rejected/expired session (during sync or at app open); cleared when
    the same account signs in again.
  - `deletion_pending`: set by `beginAccountDeletion`; cleared only on a trusted `not_completed`, never by a
    same-account sign-in; becomes `account_deleted` on confirmation.
  - `account_deleted`: permanent; the queue is never sent to any account.
- **Account switch**: another account signing in makes the current store inactive (entry added to
  `nuqta.lockedStores`) and the new account current, without asking keep/remove first; no record or
  op is ever moved between stores, and the new account's sync gate never reads another store's
  outbox.
- **Sign out and keep** (D2 revised; approved 2026-10-29): the current store becomes inactive
  (entry added to `nuqta.lockedStores`, `nuqta.activeLocalAccount` cleared), the session is signed
  out locally; records and ops stay untouched, are never synced under another account, and sync
  again only after the same account signs in. Offered at every user sign-out (zero or more
  unsynchronized changes); a sign-out removes data only on the explicit removal choice.
- None of these states deletes anything or calls the removal below.

### Account deletion started on this device — FR-028, FR-028a–e (RB-1a, ADR-025)

```text
initialized ──user confirms (online)──► deletion_pending (sync paused; local use continues)
                 (tx: meta.deletion_*,          ├─ delete-account 200 ───────────────► confirmed
                  sync_paused_reason)           ├─ timeout / network / 401 / 5xx / 409 ─► uncertain
                                                │     = still deletion_pending; nothing deleted
                                                ▼
                          status check (anon key, request_id + secret), on app start,
                          foreground and Retry while online
                            completed      → confirmed
                            not_completed  → failed (account exists): clear meta.deletion_*,
                                             sync_paused_reason := null (or auth_required if the
                                             session is gone); sync resumes with all ops
                            unknown        → stay deletion_pending, check again later

confirmed ──► tx: sync_paused_reason := 'account_deleted', account_deleted_at; deletion fields
              kept for diagnosis; queue kept, never sent → keep/remove dialog
              Keep   → nothing more; data usable locally only
              Remove → second confirmation → removal sequence (below)
```

Rules:

1. Before the request, in order: one tx writes `meta.deletion_request_id`, `deletion_secret`,
   `deletion_requested_at` and `sync_paused_reason = 'deletion_pending'`; then the engine stops;
   only then is `delete-account` called. A crash before the tx → nothing happened; a crash after →
   the store is `deletion_pending` and is reconciled at next start.
2. Only `delete-account` 200 or status `completed` prove deletion. A timeout, network error,
   `401`, invalid credentials, `5xx`, `unknown`, or an outage never do.
3. Only status `not_completed` (never a sign-in, user decision 2026-11-02) proves the account still
   exists (= the deletion failed or never ran). Then the deletion fields are cleared, sync resumes
   (including changes made while paused), and the user is told the deletion did not complete.
4. `reconcilePendingDeletions()` checks the current local account and every inactive store
   (`nuqta.lockedStores`) whose meta is `deletion_pending`; it reads only `meta.deletion_*`.
5. Confirmation only changes the sync gate; removal happens only on the user's explicit, twice
   confirmed choice, through the removal marker (crash-safe, repeatable). Removal affects only
   that account's files and is never shown as proof of the server-side deletion.
6. Unsynchronized changes are never sent before or after the deletion, to any account
   (user decisions 2026-10-28/29).

**Not covered — deletion performed elsewhere (RB-1b, open)**: another device or support leaves no
`request_id` on this device; the device sees only a rejected session (`auth_required`) and cannot
prove deletion. The data stays usable with sync paused; it is never deleted automatically and can
be removed by user sign-out (D2).

### Inactive-store list (Welcome notice) — FR-017b

AsyncStorage key `nuqta.lockedStores` (name kept from ADR-022 rev. 2; "locked" = inactive) =
JSON array of `{ userId, inactiveSince }` (epoch ms) for stores that are **inactive** — never the
current local account. User ids are never rendered; the UI reads only "is the list non-empty" and,
on the removal screen, the `inactiveSince` dates. Written:

- **add** entry: when another account becomes the current local account while this store exists
  (`inactiveSince = now`); an expired session or uncertain account status never adds the current
  account;
- **remove** entry: when that account signs in again and becomes current, or when its store is
  removed (removal sequence step 6).

Welcome shows `welcome.lockedDataNotice` iff the list is non-empty and no current local account is
open.

Entry format `{ userId, inactiveSince }` approved 2026-10-29 at planning level, subject to tests
for migration (an older entry shape without `inactiveSince`, if any exists, is read with
`inactiveSince` unknown — never dropped), corruption (unparseable value / invalid entries) and
recovery (IR-1 below). Not runtime-verified.

**Lost or corrupt device-state keys (IR-1 — approach decided at planning level 2026-10-29;
implementation and compatibility verification pending)**: a missing/corrupt `nuqta.lockedStores`
reads as empty; a missing/corrupt `nuqta.activeLocalAccount` means no current store (Welcome). No
file is opened, synced or deleted because of either. Planned recovery with `expo-file-system`
(direct dependency gated, T068; API compatibility unverified):

1. **When**: at app start, after `completePendingRemovals`, before any store opens; read-only.
2. **Discover**: list the SQLite directory; keep only names matching exactly
   `nuqta-<canonical lowercase uuid>.db`. `-wal` / `-shm` belong to their main file; every other
   name is ignored and never touched.
3. **Exclude**: the current local account's file, ids in `nuqta.pendingStoreRemoval` (finished by
   the removal sequence instead) and ids already in `nuqta.lockedStores`.
4. **Result = unverified candidates**, held in memory only and recomputed every start (nothing is
   written, so a crash at any point leaves the same state and the scan repeats identically). A
   candidate is **not** written to `nuqta.lockedStores` and is **not** attributed to the user id in
   its name — a file name never proves ownership.
5. **Never**: open a candidate, read its meta, sync it, reassign it, show its content, list it for
   removal, or delete it.
6. **Effect**: Welcome shows the generic `welcome.lockedDataNotice` while candidates exist (no
   identity, no count; `hasLockedStores()` counts them). A candidate becomes a normal store only when an account signs in and
   `openAccountStore(sessionUserId)` opens `nuqta-<sessionUserId>.db` with a matching
   `meta.owner_user_id` (`owner_mismatch` → file untouched, not opened further, not removable). If
   that store later becomes inactive it gets a normal `{ userId, inactiveSince }` entry.
7. **Cleanup**: none in this release; unverified or ambiguous files are preserved. Any later
   cleanup needs its own decision and must run through the removal marker (crash-safe, repeatable)
   after ownership is established.

**Removing an inactive store (FR-017e, OQ-2 resolved)**: `removeInactiveStore(userId)` refuses the
current local account, then runs the removal sequence below for that id only — step 4 is skipped
(the stored session belongs to the current account) and step 6 never clears
`nuqta.activeLocalAccount`. A deleted account's kept data that became inactive is removed the
same way.

### Removal marker (explicit sign-out removal, "Remove from this device", inactive-store removal) — FR-027a

Stored **outside** the account DB (it is being deleted), in AsyncStorage key
`nuqta.pendingStoreRemoval` = JSON array of user ids. Order of a removal:

1. stop sync engine;
2. add user id to the marker (durable write);
3. close the DB and delete its files (`nuqta-<id>.db`, `-wal`, `-shm`);
4. `supabase.auth.signOut({ scope: 'local' })` if the stored session belongs to this id (after a
   deletion it only clears the now-useless stored session);
5. drop cached queries (`forgetSignedInUser`);
6. remove the user id from `nuqta.lockedStores` and clear `nuqta.activeLocalAccount` if it is this
   id, then remove it from the marker.

At every app start, before any store is opened: for each id in the marker, delete its files (no-op
if gone), and if the stored session belongs to that id, sign it out locally (`scope: 'local'`);
then clear the id. A crash after step 2 therefore always ends removed and signed out; a crash
before step 2 leaves everything as it was (nothing deleted, still signed in).

## 4. Validation

Unchanged Zod schemas (`src/features/persons/schemas.ts`, `src/features/occasions/schemas.ts`) run
before any local write (FR-008). Server check constraints remain the final authority; a server
`23514` → `validation` (blocked).

## 5. Local migration strategy

- `migrations: string[]` in `src/services/local/schema.ts`; index `i` upgrades `user_version i → i+1`.
- Each step: `withExclusiveTransactionAsync` → run SQL → `PRAGMA user_version = i+1` → commit.
- On open: run steps from `user_version` to latest; failure → stop, keep DB, surface `upgrade_failed`
  (recovery screen, FR-031); "rebuild from server" offered only if `outbox` is empty (FR-032).
- Rules: never drop/recreate `outbox` or record tables; new columns get defaults; payload JSON
  shape changes need a data migration of existing rows; every step has a fixture test from the
  previous version.
- Version 1 = the schema above.

> **Amended 2026-12-03 by `specs/007-store-safety/spec.md` FR-025f–025j (1) and
> `specs/005-transactions/spec.md` FR-025–025e (2)** (split 2026-12-03): (1) the schema version is
> read first, before any step, owner check, in-flight reset or other write; a version newer than the
> app knows → update-required state, store never written, no rebuild offered; (2) one controlled
> exception to "never drop/recreate `outbox`": the 005 step rebuilds `outbox` atomically to accept
> `transaction`, preserving every op, its `seq`, the AUTOINCREMENT counter, the index and all
> constraints, verified before commit (FR-025a–e).

## 6. Relationships

No foreign keys between persons and occasions today. Future Transactions will reference both;
its spec adds outbox dependency ordering (research R6). → Specified in
`specs/006-transactions-sync/spec.md` FR-021–021d (2026-12-03; moved from 005 by the split).
