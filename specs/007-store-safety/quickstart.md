# Quickstart / Validation: Local Store Safety (007)

How to prove the feature works. Steps marked **[GATED]** need a separate explicit user approval
(builds, device). No DEV database step: 007 changes nothing on the server. Moved from 005
quickstart (2026-12-03 split); device check IDs kept (D3, D4, D7) plus new D0 and D6-007.

## Prerequisites

- Node 22.18 (built-in `node:sqlite`), `npm ci` already done; Expo SDK 57 project as on `master`.
- No new dependency: `expo-sqlite`, `expo-file-system`, `expo-crypto` are already direct deps.

## 1. Automated (no network)

**Status: planned — none of the tests below has been written or run yet.** Every "Proves" column
states what a test must show once it exists and passes; nothing here is evidence yet.

```text
npm run typecheck          # baseline: only src/dev/DesignSystemPreview.tsx:139
npm run lint
npm test                   # all suites; 004 baseline 565, adjusted only by deleteDb.test.ts → dbFiles.test.ts (tasks §Gates); new baseline recorded by T063-007
```

| Area | Tests (new unless noted) | Proves |
|---|---|---|
| Schema detection | `tests/unit/local/schemaVersion.test.ts` | R1 table C1–C9, one case each (below); SHA-256 of all files identical before/after every case (SC-011); every case that returns a version is cross-checked by real SQLite on a **copy** (differential oracle). Until these tests have run and passed, WAL parser correctness is **unverified** |
| File removal | `tests/unit/local/dbFiles.test.ts` (replaces `deleteDb.test.ts`), `storeFiles.test.ts` (existing, updated) | R2: all four files gone; missing files ok; survivor → throws, marker kept; never opens SQLite (expo-sqlite mock asserts zero calls) |
| Newer schema | `tests/integration/sync/newer-schema.test.ts`, `tests/unit/auth/openLocally.test.ts` (new; no existing test covers `openLocally`) | FR-025f–h/SC-011: `update_required`, no request, no write, no rebuild/reset/retry action; inactive newer store skipped by `reconcilePendingDeletions`; **U3**: offline (no session, network error) `openLocally` with a newer / unreadable current store → `blockedStore` state → guard shows update-required / unreadable screen, **not** Welcome; offline with a supported store → unchanged 004 local-mode result; online paths unchanged |
| Unreadable | `tests/integration/sync/unreadable-store.test.ts` | FR-025k: Retry re-detects; remove needs two confirmations; rebuild only after version proven + queue empty |
| Removal regression | `sign-out.test.ts`, `inactive-removal.test.ts`, `auth-expiry.test.ts`, `init-recovery.test.ts` (existing, re-run unchanged) + newer-schema removal cases | FR-025l, SC-012 |

Schema-detection cases (`schemaVersion.test.ts`; fixtures from real `node:sqlite` WAL files, byte
edits on copies):

Base fixture for the WAL cases: main file at `user_version = 2`, then (with
`wal_autocheckpoint = 0`, copied while the writer is open) WAL commit **A** (`user_version = 3`,
several frames) followed by WAL commit **B** (`user_version = 4`, several frames). "Oracle" = real
SQLite opens a **copy**, runs its own WAL recovery, `PRAGMA user_version` must equal the parser's
result.

| Case | Expected |
|---|---|
| W1 Valid committed frames: A and B intact | `{ version: 4 }`; oracle agrees |
| W2 Only A committed (B never written) | `{ version: 3 }`; oracle agrees |
| W3 Uncommitted trailing frames: B's commit frame cut off (B's other frames valid) | `{ version: 3 }`; oracle agrees |
| W4 Incomplete final frame: file truncated mid-frame inside B | `{ version: 3 }`; oracle agrees |
| W5 Checksum mismatch in a non-commit frame of B | `{ version: 3 }` (last valid commit before it); oracle agrees |
| W6 Checksum mismatch in a frame of **A**, B intact after it | `{ version: 2 }` (main) — B is **not** used, parsing stopped at A's bad frame; oracle agrees |
| W7 Checksum mismatch in the very first frame | `{ version: 2 }`; oracle agrees |
| W8 Bad frame immediately after A's commit frame (first frame of B) | `{ version: 3 }` — A counts, nothing after; oracle agrees |
| W9 Salt mismatch (edited) in a frame of A, valid-looking B after it | `{ version: 2 }`; oracle agrees |
| W10 Natural stale-salt tail: checkpoint `RESTART`, then one short commit (`user_version = 5`) over a longer old WAL | `{ version: 5 }`; old-generation frames not counted; oracle agrees |
| W11 Invalid WAL header: checksum flipped / bad magic / wrong format version / header < 32 bytes / page size ≠ main | `unreadable` (no oracle needed: fail-safe) |
| W12 Discrepancy rule: any W-case where parser ≠ oracle | test fails; fix = parser classifies that case `unreadable`, never trusts its own number |
| J1 Main + 0-byte `-journal` | `unreadable` |
| J2 Main + non-empty `-journal` (copied from a real rollback-mode transaction) | `unreadable` |
| J3 Main + valid WAL + `-journal` | `unreadable` (journal wins over a readable WAL) |
| J4 `-journal` without main | `unreadable` |
| J5 Store with `-journal` opened via `openAccountStore` / `countQueuedOps` / inactive status check | `LocalStoreError('unreadable')` / `null` / skipped; expo-sqlite zero calls; no migration, rebuild or reset offered |
| J6 Retry with the journal still present | still `unreadable`; after the test removes the journal externally, Retry → version, store opens |
| J7 Explicit removal (two confirmations) of a journal store | all four files gone; database never opened |
| `-wal` or `-shm` without a main file | `unreadable` |
| Main truncated (1–99 bytes, partial page), bad magic, invalid page size | `unreadable` |
| 0-byte main + non-empty `-wal` | `unreadable` |
| 0-byte main alone | `{ version: 0 }` |
| Main + `-shm` only | main version (shm ignored) |
| No file at all | `absent` |
| Read/existence error injected | `unreadable` |

For every case: no SQLite connection on the originals (expo-sqlite mock: zero calls), SHA-256 of
all four paths (or their absence) unchanged.

## 2. Live DEV

None (no server change).

## 3. Device **[GATED]** — reference phone (OnePlus NE2215, Android 15, release build)

| # | Scenario | Pass |
|---|---|---|
| D0 | Install the **004 release** on a disposable account with persons/occasions and queued changes (airplane mode), then install the 007 build over it; reconnect | Store opens normally (schema stays 1); every record and queued change preserved; queue syncs as in 004; no update-required or unreadable screen |
| D3 | Sign-out **remove** and inactive **remove** on a disposable account with persons/occasions (after D0), run on two builds of the same commit. (a) **Debug build**: `adb shell run-as com.nuqta.app ls -la files/SQLite` (expo-sqlite default directory, `Paths.document/SQLite`, as IR-1) and md5 of the other account's files, before and after. (b) **Release build** (`run-as` unavailable, so no file listing): before removing, leave one change unsynced (offline); remove; then sign that account in again online | (a) the removed account's `.db`, `-wal`, `-shm`, `-journal` absent; other account's four files md5-identical (004 T055 side-file check repeated). (b) indirect file-level evidence via detection: re-sign-in shows first-time setup, the unsynced change is gone, and no unreadable screen appears. A surviving main file would bring the change back; a surviving `-wal`/`-shm`/`-journal` alone would classify `unreadable` (R1 C2). The other account still opens with its data. (a) is the direct proof; (b) shows the release build takes the same path |
| D4 | Interrupted removal (kill during removal) | Completed at next start, before any store opens |
| D6-007 | ar-RTL + en-LTR, light + dark: update-required screen, unreadable-store recovery screen, the two removal confirmations | DESIGN.md §54 |
| D7 | Update-required screen on device (dev build with a test-only store whose `user_version` = 3, created in the app sandbox on a disposable account) | Screen shown; files byte-identical; Keep keeps files; Remove after two confirmations deletes all four |

No real user store and no A/B store is used or modified; 004 A/B backups stay untouched.

## 4. Recovery procedures

- Update required → install the current build (FR-025j: downgrade unsupported).
- Leftover side file after removal → marker stays; next start retries automatically.
