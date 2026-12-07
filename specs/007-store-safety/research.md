# Research: Local Store Safety (007)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

## Findings from the 004 code that drive the design

| # | Code today | Why it matters for 005 |
|---|---|---|
| F1 | `createAccountStore` (`src/services/local/accountStore.ts:253`) runs `runMigrations` before anything else, then inserts `meta`, then `resetInFlight` | FR-025f: no version check exists; a newer store would be written to (`user_version` loop skips, but `INSERT meta`/`resetInFlight` still write) |
| F2 | `openDb` (`src/services/local/db.ts:41`) runs `PRAGMA journal_mode = WAL` etc. on open | Any version check must happen **before** `openDb` |
| F3 | `deleteDb` (`db.ts:88`) opens the file, `wal_checkpoint(TRUNCATE)`, `journal_mode = DELETE`, then `deleteDatabaseAsync` | Must not open a newer/unreadable store (FR-025i); replaced for every removal (FR-025l) |
| F4 | `finishRemoval` (`accountStore.ts:787`) is the only caller of `deleteDb`; `removeAccountStore`, `completePendingRemovals`, `rebuildAccountStore`, `removeInactiveStore` all route through it | One-point replacement gives FR-025l's single path |
| F12 | `authRepository.openLocally` (`authRepository.ts:152`) maps every open error to `null` (→ sign-in screen) | Offline, a newer-schema store would show Welcome instead of "update required" |
| F13 | `countQueuedOps` (`accountStore.ts:726`) opens the store with `openDb` to count | Must be gated by a version proof (FR-025k) |
| F14 | `OtherAccountData` (`src/features/sync/OtherAccountData.tsx`) removes an inactive store after one confirmation, never opens it | Newer/unreadable inactive store needs the double "unknown count" confirmation (FR-025i.2) |

---
## R1 — Reading the schema version without writing, WAL-aware (FR-025f, SC-011)

**Decision**: read `user_version` **from the files**, never through SQLite. A pure function
`schemaVersionFromBytes({ main, wal, journal, shm })` (bytes or `null` = file missing) classifies
the four files. Principle: a version is returned only when every existing file is explained by a
rule below; **anything else is `unreadable`** (fail-safe, FR-025k). An existing file is never
treated as missing.

Parsing (sqlite.org/fileformat2 §1.3, §4):

1. **Main header** (first 100 bytes): magic `"SQLite format 3\0"`; page size at offset 16
   (power of two 512…32 768, or `1` = 65 536); `user_version` = big-endian uint32 at offset 60.
2. **WAL header** (32 bytes): magic `0x377f0682`/`0x377f0683` (checksum byte order), format
   version `3007000`, page size, salts, header checksum over bytes 0–23.
3. **WAL frames** (approved 2026-12-03, documented SQLite recovery and commit rules), read strictly
   in order (24-byte header + one page):
   - A frame is valid only if it is complete, its salts equal the WAL header's salts and its
     cumulative checksum matches.
   - The **first** invalid or unverifiable frame (incomplete, salt mismatch, checksum mismatch) ends
     the log. Parsing stops there; frames after it are never examined, even if they look valid
     (never skip and continue).
   - Of the valid frames before that point, only those up to and including the **last commit
     frame** (non-zero "database size after commit") count. Valid frames after the last commit are
     uncommitted and ignored.
   - The newest counted page-1 image overrides the main file's `user_version`; with no counted
     commit, the main file's `user_version` stands.

| # | Files present | Result |
|---|---|---|
| C1 | none of the four | `absent` (new store) |
| C2 | any of `-wal`, `-journal`, `-shm` without the main file | `unreadable` — no safe explanation (an interrupted removal is completed from the marker *before* detection, 004 FR-027a, so this state is never expected) |
| C3 | main + `-journal` (any size, incl. 0 bytes) | `unreadable` — see "Rollback journal" below |
| C4 | main 0 bytes; `-wal` missing or 0 bytes; no `-journal` | version `0` (never-initialized file; migrations start at 1) |
| C5 | main 0 bytes + non-empty `-wal` | `unreadable` |
| C6 | main 1–99 bytes, bad magic, invalid page size, or size not a whole number of pages | `unreadable` (truncated/corrupt) |
| C7 | valid main; `-wal` missing or 0 bytes | main `user_version` |
| C8 | valid main + `-wal` of 1–31 bytes, bad magic/format, header checksum mismatch, or page size ≠ main page size | `unreadable` — an existing but unverifiable WAL may hold commits; it is never ignored |
| C9 | valid main + valid WAL header | rule 3: the last valid commit before the first problematic frame (checksum/salt mismatch, incomplete frame), else main `user_version`. Uncommitted trailing frames, the problematic frame and everything after it (incl. stale-salt frames left from an earlier WAL generation) are not counted — what SQLite's own recovery replays |
| — | any read or existence check fails | `unreadable` |

`-shm` next to a main file is ignored: it is a cache that the first connection of a fresh process
rebuilds from the WAL (wal-index recovery); committed content is defined by the WAL alone. Its
existence matters only for C2.

**Rollback journal (`-journal`)** (approved 2026-12-03): any existing `-journal`, whatever its size
or content, makes the store `unreadable`. Nothing opens, migrates, rebuilds or modifies the database
while its version is unknown; recovery is only Retry (detection runs again) or the explicit,
double-confirmed file-level removal (FR-025i/k). Background: our stores always run in WAL mode, where SQLite writes no rollback
journal; the only 004 code that leaves WAL mode is the removed `deleteDb`, which runs under the
removal marker. Deciding whether a journal is "hot" (whether SQLite would roll the main file back
on open, changing the header we read) requires journal-header parsing and lock checks that this
research does not establish. So any `-journal` next to a main file → `unreadable`. Limitation: a
harmless journal (e.g. an empty one) also yields `unreadable`; the user then has Retry (re-detects)
and the explicit, double-confirmed file-level removal (FR-025k). Not expected in practice.

**What is and is not established**: C1–C8 are existence/size/header checks. C9's frame rule is the
documented file format; this research does not prove it matches every SQLite build. It is therefore
**to be verified differentially** (approved test plan; not yet written or run): for every WAL fixture, the test copies the files, lets real
SQLite (`node:sqlite`) open the **copy** and run its own WAL recovery, reads `PRAGMA user_version`,
and compares it with the parser's result on the originals; originals are SHA-256-checked unchanged.
Discrepancy rule: the parser must never return a version real SQLite does not recover. Any case
where the two disagree is a defect that must be resolved by making the parser classify that case
as `unreadable` (never by trusting the parser's number); the test then asserts `unreadable` for it.
The comparison runs in tests only — at runtime the app never opens a store to cross-check (that
would write it). The device's SQLite build (bundled by expo-sqlite) is not the test's build — the
format is stable across 3.x, but this remains unverified on device (D7 covers one case).

Thin adapter `readSchemaVersion(fileName)` checks the four files and reads main + `-wal` with
`expo-file-system` (`new File(Paths.document, 'SQLite', name)`, `exists`, `bytes()`), the same
directory the IR-1 scan already uses (`discoverUnindexedStores`, T068-verified on the dev client).
Detection finishes before anything opens, checkpoints, migrates, rebuilds or writes the store;
only a version ≤ `SCHEMA_VERSION` lets `openDb` run.

**Rationale**:
- Byte-identical guarantee (SC-011) is only achievable without SQLite: any SQLite reader of a WAL
  database writes read-marks into `-shm` and may create `-wal`/`-shm`; `immutable=1` would ignore
  the WAL (violates FR-025f).
- expo-sqlite 57's open options (`enableChangeListener`, `useNewConnection`, …) have no read-only
  flag, and closing the last connection of a WAL database checkpoints it.
- Works on corrupt files (classified, never thrown past; unclassifiable = `unreadable`), same code
  under Jest (Node `fs` bytes) and on device.
- ~80 lines including the checksum; the format is stable and documented (sqlite.org/fileformat2).

**Alternatives rejected**: SQLite read-only/URI open (writes `-shm`, not offered by expo-sqlite);
`immutable=1` (misses WAL commits); main-header only (misses WAL-only commits — the SC-011
fixture); storing the version in AsyncStorage (a second source of truth that can disagree with the
file).

**Ceiling**: whole `-wal` read into memory; WAL is bounded by auto-checkpoint (~4 MB default).
Noted in a code comment at the read.

**Where it runs**: inside `openAccountStore` **before** `openDb`, only when this process holds no
handle to that file (an open handle means the version was already proven this session). Also
before `countQueuedOps` (F13) and on the "remove inactive store" tap (F14).

`SCHEMA_VERSION = migrations.length` (1 in 007; 2 after 005's migration 2). `version > SCHEMA_VERSION` →
`LocalStoreError('newer_schema')`; `unreadable` → `LocalStoreError('unreadable')`.

## R2 — One file-level deletion for every removal (FR-025i, FR-025l, SC-012)

**Decision**: replace the body of `deleteDb(fileName)` with `deleteDbFiles(fileName)`:

1. Caller has already closed this app's handle (`closeAccountStore` — unchanged in `finishRemoval`;
   `guardClose` waits for running statements).
2. Delete, if present, in this order: `-wal`, `-journal`, `-shm`, then the main file
   (`File.exists` → `File.delete()`).
3. Verify none of the four exists; any survivor → `LocalStoreError('io')`, so the removal marker
   (`nuqta.pendingStoreRemoval`) stays and `completePendingRemovals` retries at next start
   (004 FR-027a, unchanged).

Missing files count as removed (repeatable after a crash at any step). The database is never
opened. All existing callers keep their sequence (`finishRemoval` → marker → session → index),
so sign-out remove, inactive removal, rebuild from server and interrupted-removal completion all
use it with no other change.

**Order rationale**: side files first, main last. With the marker the order never matters; if the
marker were ever lost, a surviving main file is a consistent older database of the same account,
while a surviving `-wal` next to a re-created main file could be replayed into it.

**Alternatives rejected**: keep checkpoint-then-delete for supported stores (two paths, and it
opens files — spec FR-025l chose one path); `deleteDatabaseAsync` (main file only, throws when
missing).

## R11 — Newer-schema / unreadable states in the UI (FR-025g, FR-025k, F12)

**Decision**:
- `loadAccountStore` maps `newer_schema` → guard state `update_required`, `unreadable` →
  `unreadable` (shows `init.upgradeFailed` + Retry + `unreadable.remove`, never rebuild).
- `authRepository.openLocally` (offline path): on `newer_schema`/`unreadable` it returns a
  local-only result `{ session: null, profile: null, blockedStore: state, userId }` so the guard
  shows the state screen offline too, instead of Welcome. **Touches Authentication** — approved
  2026-12-03 (U3, plan §Touches #3).
- Sign out from either state: Keep → `deactivateStore` (never touches files); Remove → two
  confirmations (`unreadable.confirmBody` → `unreadable.finalBody`) → `removeAccountStore(…,
  { signOut: true })` (R2).
- `OtherAccountData`: on Remove tap, `readSchemaVersion` of that store; supported → existing
  single confirmation; newer/unreadable → the same two `unreadable.*` confirmations.
- `countQueuedOps` returns `null` unless `readSchemaVersion` proves `version ≤ SCHEMA_VERSION`
  → rebuild offered only then and at 0 (FR-025k).

## R14 — Test strategy (store-safety part; the realistic 004 fixture and the discard race moved to 005 and 006)

- **WAL-only newer version**: fixture opened with `wal_autocheckpoint=0`, `PRAGMA user_version =
  3` committed, files copied while the writer connection is still open (so the commit is only in
  `-wal`); SHA-256 of every file before/after detection. Two-commit fixture (A then B) with
  variants from real WAL bytes — the full case list W1–W12 (commit boundaries, bad frame before a
  valid later commit, incomplete frame, salt/checksum mismatch, invalid header) and J1–J7 (rollback
  journal) is in [quickstart §1](quickstart.md). Every WAL case is compared with real SQLite
  recovery on a **copy** (`PRAGMA user_version`) — R1 differential oracle and discrepancy rule.
- **File-level removal**: the jest-expo in-memory `expo-file-system` mock for unit tests; a
  Node-fs-backed adapter for the real-file tests.
