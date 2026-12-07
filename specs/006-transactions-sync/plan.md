# Implementation Plan: Transactions Sync

**Branch**: `feature/006-transactions-sync` (not created — needs an explicit user request,
Constitution X; `.specify/feature.json` still points at `specs/005-transactions`) | **Date**: 2026-12-03 |
**Spec**: [spec.md](spec.md)

**Status**: Draft (new) — split from the 005 plan on 2026-12-03; needs approval.

## Summary

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

Server: one new table with `version`/`last_op_id`, owner-checked composite foreign keys and RLS
mirroring occasions. The engine gains one SQL predicate (transaction ops wait until their
person/occasion is confirmed — it replaces 005's hold predicate) and a `23503` outcome; the full pull
is paged and includes transactions; cascade discard and Needs Attention cover transactions. No new
store, queue, engine or endpoint. Releases together with 005.

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2 (Hermes)

**Primary Dependencies**: existing only — `expo-sqlite ~57.0.4`, `expo-file-system ~57.0.7`,
`expo-crypto`, `@supabase/supabase-js`, TanStack Query, i18next, Zod. **No new dependency.**
**Storage**: server: Supabase Postgres `transactions` (migrations 0010, 0011 — written, not
applied). Device: 005's schema v2, unchanged.

**Testing**: Jest (`jest-expo`) with the `node:sqlite` adapter; extended fake backends; live DEV
suite **[GATED]**; device re-verification **[GATED]** ([quickstart.md](quickstart.md)).
**Target Platform**: Android-first (reference phone OnePlus NE2215, Android 15, release build;
emulator `Nuqta_API_34` for dev).

**Project Type**: mobile app (Expo Router) + Supabase (no custom server)
**Constraints**: foreground-only sync, one active device (004); no installs/builds/DEV/device
actions without approval.

**Scale/Scope**: 1 newly synced entity, 2 server migrations, 0 new screens (Needs Attention cards).

## Constitution Check

| Principle | Status | Evidence |
|---|---|---|
| I Spec-Driven | ⏳ | Draft (new) after the split; needs spec/plan/tasks approval and analyze before implementation |
| II Simplicity/YAGNI | ✅ | Reuses store, outbox, engine, `remote.ts`; one SQL predicate instead of a dependency subsystem; `archived_at` naming lets sync code stay generic. Known ceiling, noted in a code comment: full (paged) pull |
| III Domain Correctness | ✅ | Absolute-value payloads (FR-019e); server per-row amount CHECK |
| IV Security by Default | ✅ | RLS on `transactions` (no delete policy); composite FKs make cross-user references impossible at the database; client never sets `version`; no service role in client |
| VI Arabic/RTL | ✅ | new `sync` keys ar/en, parity test; `{{n}}` counts |
| VII Test Critical Behavior | ✅ | Dependency, attempt accounting, idempotency, cascade, discard race, paging, live RLS — quickstart §1–§2 |
| VIII Responsibility Boundaries | ✅ | Only `services/sync` talks to Supabase |
| IX Scope Discipline | ✅ | Extending sync to transactions is approved by this spec (P2) as IX requires; no multi-device, background sync |
| X Agent Safety | ✅ | No Git write, no install, no migration applied, no device action in planning |

**Touches outside the new modules** (each needs the user's implementation approval, as in 004;
numbering kept from the 005 plan):

1. `src/services/local/accountStore.ts` — waiting predicate (replaces 005's hold predicate),
   `markInFlight` boolean, `markWaiting`, `waitingOn`, `discardPlan`/`discard(expected)`,
   `locate`/`initialize` over three entities.
2. `src/services/sync/{remote,syncEngine}.ts` — undo 005's narrowed `TABLES` typing and `sendOp` transaction
   throw (005 T079) and add `TABLES.transaction`, `23503`, `id_collision`, paged
   pull of three tables, waiting handling, skip on `markInFlight` false.
4. `src/features/sync/{useSyncIssues,useSyncEngine}` and `src/app/(app)/sync-issues.tsx` — cascade
   dialogs, transaction cards, transaction invalidation.
7. `supabase/migrations/0010`, `0011` — new; adds `unique (id, user_id)` to persons/occasions.
8. Governance docs — [governance-drafts.md](governance-drafts.md), applied as a separate step.

## Design decisions (detail in [research.md](research.md))

| # | Topic (user item) | Decision |
|---|---|---|
| 4 | Dependency-aware sync | Head-op rule unchanged (later ops of a transaction never overtake its create); `nextOps`/`nextAttemptAt` exclude a transaction head op whose **effective references** (head payload over the last confirmed snapshot) name a local unconfirmed record; `23503` → `markWaiting` (state-guarded refund, net 0 attempts) or `dependency_missing` (R4; sync-protocol §Effective references, §Attempt accounting) |
| 5 | Idempotency/versioning/false conflict | 004 mechanism unchanged; server `archived_at` = delete so `sendOp`'s guard and reconciliation apply verbatim (R5, R7). Version guard = client protocol rule; server enforces the archived-row lock, ownership, constraints and `version` trigger (backend-api G22, C1) |
| 6 | Atomic cascade discard + eligibility | `discardPlan` + `discard(expected)` re-validated under the write lock; refusal for confirmed dependents; `markInFlight` conditional on `pending`; both race orderings tested on real SQLite (R6; sync-protocol §Discard vs send) |
| — | Full pull | Keyset paging per table (`order id`, `gt last`, request 1 000), table ends only on an **empty page** (a server cap below 1 000 cannot truncate), all pages of all tables before any write (R8) |
| — | Server ownership | Composite FKs `(ref_id, user_id)` NO ACTION + `unique (id, user_id)` on persons/occasions; `transactions.user_id → profiles on delete cascade` keeps account deletion working (R7, data-model §1) |

## Implementation sequence (input to `/speckit-tasks`)

Each phase ends with `npm test` green (baseline B005 from 005 T063-005) before the next starts.

1. **Governance** — apply [governance-drafts.md](governance-drafts.md) after user approval (ADR-028, architecture/product/security notes).
2. **Server migrations written** — `0010`, `0011` (not applied).
3. **Store + sync** — waiting predicate replaces the hold, `markInFlight` boolean, `markWaiting`, `23503`, paged three-table pull, `TABLES.transaction`; dependency/idempotency/conflict tests parametrized over transactions; 004 sync regression.
4. **Cascade discard + Needs Attention** — `discardPlan`/`discard(expected)`, dialogs (`cascade.*`), transaction cards; tests SC-010(b).
5. **[GATED] Live DEV** — apply 0010/0011, G18–G26 live suite, account deletion, Advisors, `max_rows` check.
6. **[GATED] Device** — D2, D6-006 (DEV migrations first).
7. **Wrap-up** — typecheck/lint/full suite, STATUS.

## Migration and rollback strategy

| Layer | Forward | Failure / rollback |
|---|---|---|
| Server 0010/0011 | Applied on DEV only after approval; additive (new table, two unique constraints) | Header rollback SQL (drop table, drop constraints), valid only before a syncing client ships |

## Sync dependency and deletion safety strategy

- **Order**: only a transaction's head op is selectable, and only when its effective person and
  occasion (head payload over the last confirmed snapshot) are confirmed (`server_version` set).
  Waiting is pending, writes nothing, costs no attempt, arms no timer, never blocks. Unrelated
  records keep syncing (head-op-per-record unchanged).
- **Defense**: server composite FKs reject unknown/foreign references with `23503`; the engine turns
  that into waiting (dependency still local-unconfirmed) or a specific Needs Attention reason.
- **Normal delete**: one-way archive, one queued `archive` op, version-guarded, idempotent.
- **Cascade discard**: only for a never-confirmed person/occasion whose creation is blocked; all
  dependents never-confirmed; re-validated inside the deleting transaction; refused when any
  confirmed transaction depends on it; any failure rolls back everything; ops already being sent
  cannot be discarded (in-flight check) and a discarded op can no longer be sent (`markInFlight`
  conditional on `seq` + `pending`; engine sends only an accepted op); both orderings tested on
  real SQLite.

## Testing and device-verification plan

See [quickstart.md](quickstart.md): §1 automated (dependency, attempt accounting, idempotency,
004 sync regression, cascade, discard race, delete reaching the server, paging, copy parity), §2 live
DEV G18–G26 **[GATED]**, §3 device D2 and D6-006 **[GATED]**.

## Unresolved decisions and conflicts

| # | Item | Status | Decision still required from the user |
|---|---|---|---|
| U2 | Hosted `max_rows` value | Informational, **[GATED]** read | None for correctness (paging ends on an empty page). Only: approve the read-only DEV check in the live phase |
| U4 | Server column for "deleted" named `archived_at` | **Approved 2026-12-03 within 005, carried over by the user** | — (actions say "delete" — `حذف المعاملة`; the confirmation body says the transaction is archived — U1 `delete.body`) |
| U5 | `unique (id, user_id)` added to `persons` and `occasions` as targets of the composite FKs | **Approved 2026-12-03 within 005, carried over by the user** | — (0010, additive; rollback drops them) |
| U6 | `markInFlight` transitions only a `pending` op and returns a boolean; engine sends nothing on `false` | **Approved 2026-12-03 within 005, carried over by the user** | — (004 regression coverage: quickstart §1 "004 sync regression") |
| U7 | One `sync_log` row per discarded record, `outcome = 'discarded'`, ids only (`sync_log.outcome` has no CHECK → no schema change) | **Approved 2026-12-03 within 005, carried over by the user** | — |
| U9 | Id collision gets a dedicated Needs Attention reason (`id_collision`) and message instead of the generic 004 `server_error` card | **Approved 2026-12-03 within 005, carried over by the user**: copy `sync:reason.idCollision` as proposed; action **Discard only** (no Retry — the same id cannot succeed); **transactions only** — 004 persons/occasions behavior unchanged. The collision can only occur on a **create** (`23505` + row not visible, FR-019c) | — |
| U12 | Effective references = `server_snapshot` + head op's own changes; only the head op is sendable | **Approved 2026-12-03 within 005, carried over by the user** | — |

## Project Structure

### Documentation (this feature)

```text
specs/006-transactions-sync/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/sync-protocol.md   # store/sync deltas, outcomes, loop, paging
├── contracts/backend-api.md     # migrations 0010/0011, guarantees G18–G26
├── contracts/ui-screens.md      # Needs Attention cards, cascade copy, sync keys
├── governance-drafts.md         # ADR-028 + doc notes (draft)
└── checklists/requirements.md
```

### Source Code (repository root)

```text
supabase/migrations/0010_create_transactions.sql, 0011_transactions_rls.sql
src/services/local/accountStore.ts       # waiting predicate, markInFlight/markWaiting, discardPlan/discard
src/services/sync/{remote,syncEngine}.ts # transaction table, 23503, id_collision, paging, waiting
src/features/sync/{useSyncIssues,useSyncEngine}.ts, src/app/(app)/sync-issues.tsx
src/i18n/locales/{ar,en}/sync.json       # cascade.*, reason.*, field.*, entity.transaction
tests/helpers/fakeTransactionsBackend.ts (+ paging in fake persons/occasions backends)
tests/unit/local/outboxStates.test.ts, tests/unit/sync/remote.test.ts
tests/integration/sync/{dependencies,cascade-discard,discard-race}.test.ts
tests/integration/transactions/rls-isolation.test.ts (live)
```

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Full (paged) pull of three tables on every refresh — known ceiling (~2,000 rows per account, 004), `ponytail:` comment in T030 | Keeps 004's simple full-refresh model and stays correct beyond the server's `max_rows` cap (SC-013) | Incremental pull needs server change tracking and tombstones — out of scope until the ceiling is measured (005 SC-004) |
