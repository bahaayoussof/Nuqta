# Implementation Plan: Offline-First App Experience

**Branch**: `feature/004-offline-first` (created 2026-10-28 from `master` @ `18df64c`, user request) |
**Date**: 2026-10-28 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/004-offline-first/spec.md` (clarified 2026-10-28:
D1–D5 approved, Q3 locked store (superseded 2026-10-29 by ADR-026: sync pause, local use continues), Q4 Keep mine = changed fields only, Q5 foreground-only sync; D6
governance text approved in [governance-drafts.md](governance-drafts.md) and **applied
2026-10-28** via T001–T003).

## Summary

Persons and Occasions become local-first. Each account gets its own SQLite database on the device
(`expo-sqlite`, the only new dependency). Every user action is one atomic local transaction that
updates the record and appends an operation to a durable outbox; the UI reads only the local
database through the existing repositories and TanStack Query hooks. A foreground sync engine sends
outbox operations per record in order, one at a time, over the existing PostgREST + RLS API. Exactly-
once effects come from client-generated record ids (create), a per-operation `last_op_id` written on
the row (proves a lost response already landed), and a server-incremented `version` column (rejects
stale changes from another device → D1 decision). One additive server migration (`0008`) adds
`version` + `last_op_id` to `persons` and `occasions`. Initialization, schema upgrades and sync
confirmation are each single transactions; auth rejection pauses sync instead of signing out.

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2 (Hermes)

**Primary Dependencies**: existing stack + `expo-sqlite ~57.0.4` (SDK 57 bundled version, verified
in `node_modules/expo/bundledNativeModules.json`; **not installed** — gated task). `expo-crypto`
(installed) provides `randomUUID()` for record and operation ids. No connectivity library (R7).

**Storage**: device: one SQLite file per account (WAL, `synchronous=FULL`); server: Supabase
Postgres `persons`/`occasions` + `version`, `last_op_id` (migration 0008).

**Testing**: Jest `jest-expo` with a `node:sqlite` adapter (Node 22.18 built-in; spike verifies it
loads under Jest) + extended fake backends with fault injection; live RLS/guarantee suite on DEV
(gated); device walkthrough (gated). See [testing-plan.md](testing-plan.md).

**Target Platform**: Android-first (`Nuqta_API_34`); nothing Android-only in the design except the
backup-exclusion config.

**Project Type**: mobile app (Expo Router) + Supabase backend (no custom server)

**Performance Goals**: local save visible ≤ 1 s (SC-002); sync start ≤ 10 s after reconnect, 100 ops
≤ 60 s (SC-004)

**Constraints**: no silent data loss (FR-020); RLS stays authoritative; foreground-only sync, no
background-task dependency (Q5); single active device per account (D1); OS-level data protection
only, DB excluded from backup/device transfer, release non-debuggable (D4); session expiry,
`401`, network/server errors and uncertain deletions only pause sync — local read/write continues,
nothing is deleted (ADR-026, superseding the Q3 lock); no install/build/DEV access before approval

**Scale/Scope**: 2 synced entities, hundreds of rows per account; ~6 new source modules, 1 server
migration, 1 new screen, 1 new shared component, 1 i18n namespace

No `NEEDS CLARIFICATION` remains in research; open items are the user decisions D1–D6 and the
**verify** items in research (each owned by a task).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Evidence |
|---|---|---|
| I Spec-Driven | ✅ | Spec → plan → tasks; no code; implementation waits for approval |
| II Simplicity/YAGNI | ✅ with note | Smallest durable design found (R1–R7): no sync service, no RPC layer, no connectivity lib, full pull, no op squashing, single in-flight op; each shortcut marked `ponytail:` with its ceiling. The feature itself is inherently complex — justified below |
| III Domain Correctness | ✅ | No money yet; balances stay derived; ordering independent of device clock; no stored derived values except the `sync_state` cache, recomputed in the same transaction as the outbox |
| IV Security by Default | ✅ | RLS unchanged and authoritative for every sync request; no service role; client never sets `user_id`/`version`; per-account files with owner check (risk S1–S8) |
| V Shared Design System | ✅ | Reuses `Badge`, `Dialog`, `Toast`, `SessionCheckView`, `EmptyState`; one new shared `SyncStatusBar`; DESIGN.md documentation task first |
| VI Arabic/RTL | ✅ | `sync` namespace ar/en, `n` interpolation, parity test |
| VII Test Critical Behavior | ✅ | Idempotency, ordering, durability, isolation, recovery, account-deletion tests (A1–A12) |
| VIII Responsibility Boundaries | ✅ since T001/T002 (VIII + Architecture Layering reworded, ADR-005 amended by ADR-022) | Layering kept (UI → hooks → repository → store/sync → Supabase); repositories hit the local store and only `services/sync` + `services/auth` talk to Supabase; TanStack Query owns the lifecycle of local queries |
| IX Scope Discipline | ✅ since T001 (constitution 1.2.0, 2026-10-28) — was ❌ | IX now approves offline-first local storage + sync for spec 004 in exactly the planned scope (per-account store, outbox, Supabase/RLS, one active device); multi-device, background sync and new entities stay out of scope |
| X Agent Safety | ✅ | Only Git write so far: branch creation, explicitly requested. No installs/builds/DEV. No governance file edited. All gated steps listed |

**Touches outside the new modules** (flagged for review):
1. `src/services/persons/personsRepository.ts`, `src/services/occasions/occasionsRepository.ts` —
   bodies switch from Supabase to the local store; exported signatures and error categories kept
   (plus new `storage_full`). This edits Persons/Occasions (standing per-feature constraint
   "don't modify Persons" → **needs explicit approval**).
2. `src/features/{persons,occasions}/use*.ts` — query options `networkMode: 'always'`, invalidate
   also on sync events; `retry: false` unchanged.
3. `src/features/auth/useAuth.ts`, `routeGuard.ts`, `authRepository.ts` (`getSession` offline
   path), `(app)/_layout.tsx` — offline open, init states, `handleBackendError` pause instead of
   wipe, sign-out D2 flow, account deletion with the deletion record (ADR-025: `deleteAccount()`
   sends `request_id` + verifier, uncertain outcomes stay locked and are reconciled).
   **Authentication changes need explicit approval.**
4. `src/services/auth/supabaseClient.ts` — `global.fetch` wrapper with 15 s timeout.
5. `src/app/_layout.tsx` — start/stop sync engine with the session; AppState trigger.
6. `PersonRow`/`OccasionRow` + details headers — pending/blocked `Badge` (DS change, DESIGN.md first).
7. `app.json` — `expo-sqlite` plugin (added by `expo install`) and Android Auto Backup +
   device-transfer exclusion of `nuqta-*.db*` (R13, FR-029a).
8. `specs/decisions.md`, `specs/architecture.md`, `specs/security.md`, constitution — governance
   updates (D6), documentation only (applied 2026-10-28).
9. `supabase/functions/delete-account/index.ts` + new `supabase/migrations/0009_account_deletions.sql`
   — deletion record and `status` operation (ADR-025, contracts/backend-api.md §B5). Server-side
   change to an existing function (no new function, no custom backend); deploy/apply are gated.

**Post-design re-check**: ✅ for I–X (VIII/IX since constitution 1.2.0). No new dependency
beyond `expo-sqlite`; no new endpoint (the existing `delete-account` function gains a `status`
operation); every sync guarantee has a test (testing-plan A1–A12) and a server guarantee
(backend-api G1–G17).

## Decisions (spec §Clarifications, 2026-10-28)

| Decision | Status | Plan effect |
|---|---|---|
| D1 conflict policy + Q4 Keep mine = changed fields only | approved | field-scoped update payloads + projection invariant (data-model §2); `resolveKeepMine`/`resolveUseSaved` re-read the server row, rebase, version-guarded send (contracts/sync-protocol.md) — fixes analysis H1/H2 |
| D2 sign-out with unsynchronized changes | approved; **revised 2026-10-29** (local-first alignment); **Sign out and keep approved** (final planning decisions 2026-10-29) | count = pending + in-flight + blocked; Sync now proceeds only when all confirmed; **Sign out and keep** (`deactivateCurrentStore`, store inactive) at every count; removal only on the explicit choice — zero count asks keep/remove, never silent; marker-protected removal (data-model §3; T046, T047, T058) |
| IR-1 store rediscovery after lost device-state keys | **approach decided at planning level 2026-10-29** (`expo-file-system`); implementation and compatibility verification pending | read-only scan → in-memory unverified candidates; never attributed by name, opened, synced, reassigned or deleted; ownership only via sign-in + `owner_user_id` (data-model §3; T068 [GATED]) |
| Inactive-store management | **approved 2026-10-29** (planning level) | removal action in the authenticated app only, not Welcome; `nuqta.lockedStores` `{ userId, inactiveSince }` subject to migration/corruption/recovery tests (A13 #10); not runtime-verified |
| D3 session rejected | approved 2026-10-28; **revised 2026-10-29 (ADR-026)**: sync paused, local use continues (Q3 lock superseded) | `pauseSync('auth_required')`, indicator `sign_in_required`, current local account opens without a session (T028, T037) |
| ADR-026 local-first usage with sync gating | **approved 2026-10-29**, planning level | sync gate + `nuqta.activeLocalAccount` + inactive stores (data-model §3); confirmed deletion → keep/remove (T047, T063); implementation and verification pending |
| D4 OS-level protection only | approved | backup/device-transfer exclusion + release non-debuggable checks (T048, T055); no new dependency |
| D5 no offline limit | approved | none |
| Q5 foreground-only sync | approved | triggers + `foregroundOnlyInfo` copy; no background dependency |
| D6 governance | text approved (ADR-022 rev. 2 and architecture item with `nuqta.pendingStoreRemoval` + `nuqta.lockedStores` re-approved); **applied 2026-10-28** | T001–T003 done |
| Keep mine edit-then-undo (option b) | approved | net-unchanged exclusion inside `resolveKeepMine` (data-model §3) |
| Welcome locked-data notice | approved | FR-017b, `nuqta.lockedStores`, T059 |
| RB-1a deletion started on this device | **resolved at planning level** (ADR-025 server, ADR-026 local) | `account_deletions` record + `status` op; `deletion_pending` sync pause + reconcile; confirmed → `account_deleted` + keep/remove (data-model §1b/§3; T047, T060–T065) |
| RB-1b account deleted elsewhere | planning requirements defined 2026-10-29; **blocks final release until verified** (reconfirmed 2026-10-29) | data usable, sync paused indefinitely; status `status.signInRequiredHelp`; removal via D2 (delete, or keep → FR-017e); verify A12 #9, F15 (spec §Limitations) |
| OQ-2 inactive data of a previous account | **resolved at planning level 2026-10-29** (ADR-026 amendment) | kept inactive on account switch; explicit confirmed removal (FR-017e; T066, T067); implementation pending |
| Local-access trade-off (S6) | **accepted 2026-10-29** (ADR-026 amendment) | no local lock/auth prompt; device lock screen = primary protection; not a verified control |
| RET-1 deletion-record retention | open, not release-blocking | no purge in this release |
| P1 edit Persons/Occasions/Auth files | may be planned; implementation needs explicit approval | touches 1–6 above |
| P2 `expo-sqlite ~57.0.4` | approved in principle, **not installed** | compatibility unknowns: research R16 |

**Release blocker RB-1b (open; blocks final release, not implementation)**: data of an account
deleted elsewhere stays usable with sync paused indefinitely and is removable by D2 sign-out or,
once inactive, by "Remove saved data from another account" (FR-017e); user-facing status
`status.signInRequiredHelp`. Planning requirements are defined; it stays release-blocking until
implemented and verified (spec §Limitations, risk S9). RB-1a (deletion started on
this device) is resolved at planning level by ADR-025 + ADR-026.

## Project Structure

### Documentation (this feature)

```text
specs/004-offline-first/
├── spec.md
├── plan.md                 # this file
├── research.md             # Phase 0 (R1–R17)
├── data-model.md           # Phase 1: server 0008 + local schema + migration strategy
├── contracts/
│   ├── sync-protocol.md    # local store API, op→request→outcome, error classes, loop
│   ├── backend-api.md      # server requirements + guarantees G1–G17 (§B5 account deletion)
│   └── ui-states.md        # indicator, markers, needs-attention, dialogs, guard states, copy keys
├── testing-plan.md         # acceptance A1–A12 → tests, failure-recovery matrix
├── risk-assessment.md      # data-loss K1–K11, security S1–S8
├── quickstart.md           # verification + recovery procedures
├── governance-drafts.md    # approved constitution/ADR/doc text (D6), applied 2026-10-28
├── checklists/requirements.md
└── tasks.md                # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0008_sync_versioning.sql          # version + last_op_id + bump_version trigger (both tables)
└── 0009_account_deletions.sql        # deletion record, RLS on, no policies (ADR-025)

supabase/functions/delete-account/
└── index.ts                          # + body { op: 'delete' | 'status' } (backend-api §B5)

src/
├── services/
│   ├── local/
│   │   ├── db.ts                     # 4-method Db type, openDb(file) over expo-sqlite, pragmas
│   │   ├── schema.ts                 # migrations[] + runMigrations (PRAGMA user_version)
│   │   └── accountStore.ts           # contracts/sync-protocol.md §Local store API
│   ├── sync/
│   │   ├── remote.ts                 # PostgREST op requests + error classification
│   │   └── syncEngine.ts             # loop, backoff, triggers, status, pull
│   ├── persons/personsRepository.ts  # → local store (touch 1)
│   ├── occasions/occasionsRepository.ts  # → local store (touch 1)
│   └── auth/{supabaseClient,authRepository}.ts  # timeout fetch, offline getSession (touch 3/4)
├── features/
│   ├── sync/
│   │   ├── useSyncStatus.ts          # TanStack Query ['sync'] over store.status()
│   │   ├── useSyncIssues.ts          # blocked list + keep/use saved/discard/retry
│   │   └── useAccountStore.ts        # open/init per session user; guard states
│   ├── auth/{useAuth,routeGuard}.ts  # touch 3
│   └── {persons,occasions}/use*.ts   # touch 2
├── design-system/SyncStatusBar.tsx   # new shared component
├── app/(app)/
│   ├── _layout.tsx                   # init/offline guard states (touch 3)
│   └── sync-issues.tsx               # Needs Attention screen
└── i18n/locales/{ar,en}/sync.json

tests/
├── helpers/nodeSqliteDb.ts           # node:sqlite adapter
├── helpers/fake{Persons,Occasions}Backend.ts  # + ids, 23505, version, last_op_id, applyThenDrop
├── unit/sync/                        # remote classification, backoff, i18n parity
├── unit/local/                       # migrations, durability, isolation
└── integration/sync/                 # A1, A3–A6, A8, A9, A11, reconcile, large queue
```

**Structure Decision**: same single Expo Router app and layering as 001–003. New code lives in
`services/local`, `services/sync`, `features/sync`; existing feature modules change only at their
data source and query options.

## Implementation notes for /speckit-tasks

Order: governance docs (D6, ADRs) → spike (`node:sqlite` under Jest) → server migration written
(not applied) → local db/schema/store + tests → remote + sync engine + tests → repositories swap +
regression → auth/guard/sign-out/deletion changes → UI (DESIGN.md first, SyncStatusBar, markers,
sync-issues, dialogs, i18n) → gated: install `expo-sqlite` + rebuild, apply 0008, live suite,
advisors, device walkthrough + fault scenarios → docs/STATUS wrap-up.

Installing, rebuilding, applying migrations, live tests and device runs are separate user-approved
steps. Code that needs `expo-sqlite` at runtime can be written before install (typed against the
`Db` interface); its typecheck needs the package — so the install task precedes `db.ts`'s
`expo-sqlite` import, everything else is tested via the adapter.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Constitution IX: offline sync engine | User-requested feature (2026-10-28 brief) | Online-only cannot meet any offline requirement |
| ADR-004 superseded | Same | — |
| ADR-005/VIII: UI reads local store, TanStack Query manages local queries | Single read source avoids cache/server merge in UI | Dual read path (online server, offline cache) doubles logic and tests (R2) |
| Server columns `version`, `last_op_id` | Exactly-once + stale-change detection over PostgREST | Idempotency table + RPC (more SQL); LWW (silent overwrite) (R5) |
| New dependency `expo-sqlite` | Atomic multi-row writes (FR-007) | AsyncStorage has no transactions (R1) |
