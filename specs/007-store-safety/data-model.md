# Data Model: Local Store Safety (007)

**Date**: 2026-12-03 | **Spec**: [spec.md](spec.md) | **Research**: [research.md](research.md)

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+. No table, column or schema change: `SCHEMA_VERSION` stays 1.

### Schema version detection (FR-025f, research R1)

```text
readSchemaVersion(file) → 'absent' | { version: n } | 'unreadable'
  inputs: existence of main, -wal, -journal, -shm; bytes of main and -wal
  'absent' only when none of the four exists; any -journal (any size), any sidecar without main,
  or an invalid/unverifiable WAL header → 'unreadable' (research R1 table C1–C9)
  WAL frames: stop at the first incomplete / salt-mismatched / checksum-mismatched frame (never
  skip past it); version = last valid commit before it, else main header; uncommitted frames
  ignored. Any case where real SQLite recovery (tests, on copies) disagrees → 'unreadable'
openAccountStore(userId):
  if no open handle:
     v = readSchemaVersion(file)            -- file bytes only, no SQLite
     v == 'unreadable'          → LocalStoreError('unreadable')
     v.version > SCHEMA_VERSION → LocalStoreError('newer_schema')
  openDb → runMigrations → owner check → resetInFlight   (unchanged order after the check)
```

Nothing opens, checkpoints, migrates, rebuilds or writes the files before `v` is a supported
version; `newer_schema` keeps the FR-025g–i behavior (no write, no migration, no rebuild, no
automatic deletion).

`SCHEMA_VERSION = migrations.length` = 1 in 007 (new constant, no migration added); 005's migration 2 makes it 2.

### File-level removal (FR-025i, FR-025l, research R2)

```text
deleteDbFiles(file): delete -wal, -journal, -shm, main (each only if it exists) → verify none exists
  survivor → LocalStoreError('io') → removal marker stays → completePendingRemovals retries at next start
finishRemoval (sign-out remove, inactive removal, rebuild, interrupted-removal completion): deleteDb → deleteDbFiles
```

### Error categories

`LocalStoreErrorCategory` + `'newer_schema' | 'unreadable'` (db.ts). Guard states:
`update_required`, `unreadable` (research R11).
