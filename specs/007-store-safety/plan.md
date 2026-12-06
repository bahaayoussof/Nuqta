# Implementation Plan: Local Store Safety

**Branch**: `feature/007-store-safety` (active; `.specify/feature.json` → `specs/007-store-safety`,
2026-12-03) | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

**Status**: Approved 2026-12-03 by the user (decisions carried over from 005 as recorded). Phases 1–2
implementation authorized 2026-12-03 (T003, T007–T016, T076); T001-007 and [GATED] tasks not authorized.

## Summary

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

Before any store is opened, its schema version is read **from the files** (main header + committed
WAL frames; side files checked, anything unclassifiable = unreadable) so a newer or unreadable store
is never written; every removal becomes one file-level deletion of the database and its three side
files under the existing removal marker. No schema change (`SCHEMA_VERSION = migrations.length = 1`),
no transaction, sync or server change.

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2 (Hermes)

**Primary Dependencies**: existing only — `expo-sqlite ~57.0.4`, `expo-file-system ~57.0.7`,
`expo-crypto`, `@supabase/supabase-js`, TanStack Query, i18next, Zod. **No new dependency.**
**Storage**: device: per-account SQLite (WAL, `synchronous=FULL`), schema unchanged (v1). Server: no change.

**Testing**: Jest (`jest-expo`) with the `node:sqlite` adapter and real WAL files for fixtures; real-SQLite
oracle on copies; node-fs `expo-file-system` mock; device re-verification **[GATED]** ([quickstart.md](quickstart.md)).

**Performance Goals**: detection reads the main header and the `-wal` bytes once per store open, before
`openDb`; no new timing target — start-up stays within 004 behavior (whole-WAL read is the known ceiling,
Complexity Tracking).
**Target Platform**: Android-first (reference phone OnePlus NE2215, Android 15, release build;
emulator `Nuqta_API_34` for dev).

**Project Type**: mobile app (Expo Router) + Supabase (no custom server)
**Constraints**: no write to a store before its version is proven supported; no automatic
destruction of a newer store; no installs/builds/device actions without approval.

**Scale/Scope**: 1 new service module (`dbFiles.ts`), 2 guard states, 0 server migrations.

## Constitution Check

| Principle | Status | Evidence |
|---|---|---|
| I Spec-Driven | ✅ | Spec, plan and tasks approved by the user 2026-12-03 |
| II Simplicity/YAGNI | ✅ | File parser chosen only because no SQLite reader can be byte-neutral (research R1); one removal path replaces two (R2). Known ceiling, noted in a code comment: whole-WAL read |
| III Domain Correctness | ✅ | No money logic; unsynced changes are never lost by an automatic action |
| IV Security by Default | ✅ | Removal isolated by the account index (004 IR-1); no server change |
| V Shared Design System | ✅ | Guard screens reuse the existing recovery screen pattern and Dialog |
| VI Arabic/RTL | ✅ | `sync` keys ar/en, parity test; approved copy verbatim |
| VII Test Critical Behavior | ✅ | Detection (real WAL fixtures + SQLite oracle), removal, guard states, offline open — quickstart §1 |
| VIII Responsibility Boundaries | ✅ | Detection and removal in `services/local`; guard state in `features/sync`; UI only renders |
| IX Scope Discipline | ✅ | No new entity, no sync change |
| X Agent Safety | ✅ | No Git write, no install, no device action in planning |

**Touches outside the new modules** (each needs the user's implementation approval, as in 004):

1. `src/services/local/{db,schema,accountStore}.ts` — detection before open, `deleteDb` →
   `deleteDbFiles`, `SCHEMA_VERSION` constant, `countQueuedOps` gate, `inactiveStoreReadable`.
3. `src/services/auth/authRepository.ts` — `openLocally` reports `update_required`/`unreadable`
   offline instead of falling back to sign-in (**Authentication change, approved U3**).
4. `src/features/sync/{useAccountStore,useSignOutFlow,SignOutDialogs,OtherAccountData}` and
   `src/app/(app)/_layout.tsx` — guard states, unknown-count removal confirmation.
8. Governance docs — [governance-drafts.md](governance-drafts.md), applied as a separate step.

(Numbering kept from the 005 plan's Touches list.)

## Design decisions (detail in [research.md](research.md))

| # | Topic (user item) | Decision |
|---|---|---|
| 1 | WAL-aware read-only version detection | Classify main + `-wal` + `-journal` + `-shm` from existence and bytes (`expo-file-system`); never SQLite; `absent` only when no file exists; any `-journal`, sidecar without main, or unverifiable WAL → `unreadable`; committed WAL frames per SQLite's documented rules (stop at the first invalid frame, last valid commit before it), compared with real SQLite recovery on copies — any discrepancy → `unreadable`. Runs before `openDb`, before `countQueuedOps`, on inactive removal and inactive status checks. `newer_schema` / `unreadable` errors (R1 table C1–C9) |
| 2 | Unified file-level deletion | `deleteDbFiles`: delete `-wal`, `-journal`, `-shm`, main; verify all gone else throw → marker stays → retried at next start. Single replacement inside `finishRemoval` covers sign-out remove, inactive removal, rebuild, crash completion (R2) |

## Implementation sequence (input to `/speckit-tasks`)

Each phase ends with `npm test` green (004 baseline 565, adjusted by `deleteDb.test.ts` →
`dbFiles.test.ts` only) before the next starts.

1. **Governance** — apply [governance-drafts.md](governance-drafts.md) after user approval (ADR-027 store safety, security note).
2. **Store safety foundation** — `dbFiles.ts` + tests with real WAL fixtures; replace `deleteDb`; re-run all 004 removal tests; `SCHEMA_VERSION`; detection in `openAccountStore`/`countQueuedOps`; `newer_schema`/`unreadable` errors.
3. **Guard states + auth touch** — `update_required` / `unreadable` screens, `openLocally` mapping, sign-out Keep/Remove with two confirmations, `OtherAccountData` unknown-count path; tests. Lands in the same phase as step 2 (detection without its guard states is not shippable).
4. **[GATED] Device** — D0, D3, D4, D6-007, D7.
5. **Wrap-up** — typecheck/lint/full suite (record the baseline for 005), STATUS, release note for FR-025j.

## Migration and rollback strategy

| Layer | Forward | Failure / rollback |
|---|---|---|
| Newer store (v > `SCHEMA_VERSION`; in 007 any v ≥ 2, incl. a store upgraded by 005) | Not opened; update-required state | Nothing to roll back — files untouched; only explicit double-confirmed file-level removal |
| Unreadable store | Not opened; Retry / explicit removal | Rebuild from server only after a later detection proves v ≤ `SCHEMA_VERSION` and the queue is empty |
| Removal | Marker written first; file-level delete; verify | Any leftover file → marker stays → `completePendingRemovals` retries before any store opens |

## Testing and device-verification plan

See [quickstart.md](quickstart.md): §1 automated (detection, removal, newer/unreadable, offline
open, 004 removal regression), §3 device D0, D3, D4, D6-007, D7 **[GATED]** — including the required
repeat of 004's removal tests and T055 side-file device check (FR-025l).

## Unresolved decisions and conflicts

| # | Item | Status | Decision still required from the user |
|---|---|---|---|
| U3 | `authRepository.openLocally` change so the update-required / unreadable state shows offline instead of sign-in | **Approved 2026-12-03 within 005, carried over by the user** (Authentication touch #3) | — (research R11; test in quickstart §1 Newer schema / Unreadable) |
| U8 | Device D7 needs a test-only newer-schema store crafted in a disposable account's sandbox (dev build) | **Approved 2026-12-03 by the user** — test-only `user_version = 3` store in a disposable account, used at the device phase; T072 itself stays **[GATED]** | — |
| U10 | Any `-journal`, or any sidecar without its main file → `unreadable` | **Approved 2026-12-03 within 005, carried over by the user** | — (recovery = Retry or explicit double-confirmed file-level removal) |
| U11 | WAL frames per SQLite's documented recovery/commit rules; stop at the first invalid frame; invalid header → `unreadable`; real-SQLite comparison on copies, discrepancy → `unreadable` | **Approved 2026-12-03 within 005, carried over by the user** (rule). Correctness **unverified** until the planned tests run | — |

## Project Structure

### Documentation (this feature)

```text
specs/007-store-safety/
├── spec.md, plan.md, research.md, data-model.md, quickstart.md, tasks.md
├── contracts/store-api.md      # dbFiles + store open/removal changes
├── contracts/ui-screens.md     # update-required / unreadable states
├── governance-drafts.md        # ADR-027 (store safety) — draft
└── checklists/requirements.md
```

### Source Code (repository root)

```text
src/services/local/dbFiles.ts        # NEW: schemaVersionFromBytes, readSchemaVersion, deleteDbFiles
src/services/local/db.ts             # − deleteDb; + error categories
src/services/local/schema.ts         # + SCHEMA_VERSION = migrations.length (1)
src/services/local/accountStore.ts   # detection before open, countQueuedOps gate, inactiveStoreReadable, finishRemoval
src/services/auth/authRepository.ts  # openLocally state mapping (touch 3)
src/features/sync/…, src/app/(app)/_layout.tsx   # guard states, removal confirmations
src/i18n/locales/{ar,en}/sync.json   # updateRequired.*, unreadable.*
tests/helpers/{walFixtures,nodeFsExpoFileSystem}.ts
tests/unit/local/{schemaVersion,dbFiles}.test.ts, tests/unit/auth/openLocally.test.ts
tests/integration/sync/{newer-schema,unreadable-store}.test.ts
```

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Custom WAL/header byte parser (~80 lines) | FR-025f + SC-011 require reading a WAL-committed version with files byte-identical | Any SQLite reader writes `-shm`/may create `-wal`; expo-sqlite has no read-only open; `immutable=1` ignores the WAL |
