# Contract: Local Files and Store Open/Removal — Store Safety (007)

Delta to [004 sync-protocol](../../004-offline-first/contracts/sync-protocol.md). Sections not
listed are unchanged. Moved from 005 `contracts/sync-protocol.md` (2026-12-03 split).

## Local files (`src/services/local/dbFiles.ts`, new)

| Function | Contract |
|---|---|
| `schemaVersionFromBytes(files: { main, wal, journal, shm })` | Pure. Each entry is `Uint8Array \| null` (`null` = file does not exist; `journal`/`shm` only need existence). Returns `'absent'`, `{ version }` or `'unreadable'` per the classification table in research R1. Never throws. |
| `readSchemaVersion(fileName)` | Checks existence of `<fileName>`, `-wal`, `-journal`, `-shm` and reads main + `-wal` bytes via `expo-file-system`; any read/existence error → `'unreadable'`. Writes nothing, creates nothing, opens no SQLite connection. |
| `deleteDbFiles(fileName)` | Deletes `-wal`, `-journal`, `-shm`, main (each only if it exists), then verifies none exists; survivor → `LocalStoreError('io')`. Never opens the database. Missing = removed. |

`<dir>` = `new Directory(Paths.document, 'SQLite')` (the expo-sqlite default directory; same as IR-1).

`db.ts`: `deleteDb` is removed; `LocalStoreErrorCategory` gains `'newer_schema' | 'unreadable'`.

## Local store API (`accountStore.ts`, `schema.ts`) — changes

| Member | Change |
|---|---|
| `SCHEMA_VERSION` (schema.ts, new) | `= migrations.length` (1 in 007; 2 after 005's migration 2) |
| `openAccountStore(userId)` | Before `openDb`, when no handle is open: `readSchemaVersion` → `unreadable` → throw `unreadable`; `> SCHEMA_VERSION` → throw `newer_schema`. File untouched in both cases. |
| `countQueuedOps(userId)` | `null` unless `readSchemaVersion` proves `≤ SCHEMA_VERSION` (FR-025k) |
| `inactiveStoreReadable(userId)` (new) | `readSchemaVersion` → `true` only for `absent`/supported version (drives the removal confirmation, FR-025i.2) |
| `finishRemoval` | `deleteDb` → `deleteDbFiles` (FR-025l). Sequence, marker, sign-out and index steps unchanged. |

## Requests in flight / local access

The update-required and unreadable states never start the engine for that store.
