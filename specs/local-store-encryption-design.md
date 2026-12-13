# Design note: encrypting the local store with SQLCipher

Status: draft for the owner's decision. Nothing here is implemented. When approved, it becomes a
numbered feature through `/speckit-specify`.

## Why

Each account's records, outbox and profile sit in `SQLite/nuqta-<userId>.db` as plain SQLite.
App backups are already off (`allowBackup: false`), so the remaining risk is a rooted or seized
phone. PR #26 (not merged) encrypts the stored Supabase session with a key in SecureStore; this
note covers the database itself.

## The constraint that makes this hard

007 Store Safety reads the schema version from the raw bytes of the main file and its `-wal`
before anything opens the store (`src/services/local/dbFiles.ts`). Opening a WAL database writes
`-shm` and checkpoints on close, so only a byte reader can leave a newer store untouched.

With default SQLCipher settings the first 16 bytes of the file are a random salt and everything
else is ciphertext. The reader would class every encrypted store as `unreadable`, and the app
would block the user's own data.

## Recommendation: SQLCipher 4 with a 64-byte plaintext header

SQLCipher can leave the start of page 1 unencrypted (`PRAGMA cipher_plaintext_header_size`).
At 64 bytes, the SQLite magic string, page size (bytes 16–17) and `user_version` (bytes 60–63)
stay readable, in the main file and in page-1 frames of the WAL. The salt then has to be passed
explicitly, so the key is stored in SQLCipher's raw form, `x'<64 hex key><32 hex salt>'`.

**Spike, 2026-12-10** (desktop, SQLCipher 4.12 through Python's `sqlcipher3`; expo-sqlite
vendors 4.7.0, same v4 format):

- A plain WAL store at version 2 with 2,000 Arabic-text rows was exported with `sqlcipher_export`
  into a copy with a 64-byte plaintext header. The copy's header showed the magic string, page
  size 4096, reserved bytes 80 and `user_version` 2.
- The copy was opened in WAL mode, `user_version` set to 3 and the files copied while the
  connection was open, to stand in for a crash. Page 1's frame in the WAL showed version 3 in
  plain bytes.
- The app's own `schemaVersionFromBytes` read the crash copy as `{ version: 3 }`, the cleanly
  closed copy as `{ version: 3 }` and the original as `{ version: 2 }`. No change to
  `dbFiles.ts` is needed.
- A wrong key fails to open. Plain SQLite on the encrypted file fails with "database disk image
  is malformed".

The header's reserved-bytes field (byte 20) is 0 for a plain expo-sqlite store and 80 for an
encrypted one, so the files themselves say which kind a store is. No separate flag is needed.

The alternatives were weaker:

- **A plain marker file next to the store** holding the version: it can disagree with the
  database after a crash between the commit and the marker write, and an older build reading a
  stale, lower marker would open a newer store.
- **Open with the key and read `PRAGMA user_version`:** gives up 007's "never open a newer store"
  guarantee.

## The key

- 32 random bytes plus a 16-byte salt per account, from `expo-crypto`, kept in SecureStore under
  `nuqta.storeKey.<userId>`. This needs `expo-secure-store`, which PR #26 adds, so this work
  should land after #26.
- Never written to AsyncStorage, logs, notes or test fixtures.
- Deleted after the store's files in the removal sequence (`finishRemoval`), so a crash between
  the two leaves an unused key, not a store without its key.

## Migrating an existing plain store

Runs when the current account's store opens, after the 007 check and before the sync engine
starts. The outbox is copied with everything else, so unsynced changes are kept.

1. Read the key from SecureStore, or create it, write it and read it back.
2. On the open plain store: `PRAGMA wal_checkpoint(TRUNCATE)`.
3. Remove any leftover `nuqta-<id>.db.enc` files from an earlier try.
4. `ATTACH 'nuqta-<id>.db.enc' AS e KEY "x'…'"`, `PRAGMA e.cipher_plaintext_header_size = 64`,
   `SELECT sqlcipher_export('e')`, then `PRAGMA e.user_version = <source version>`, because the
   export does not copy it. `DETACH`.
5. Check the copy: open it with the key, `PRAGMA cipher_integrity_check` and
   `PRAGMA integrity_check` both clean, the same row count in every table, the same
   `sqlite_sequence` value for the outbox and the same `user_version`. Any difference stops here
   and deletes the copy; the plain store stays as it was.
6. Close both. Rename `nuqta-<id>.db` to `nuqta-<id>.db.plain`, then `.enc` to `nuqta-<id>.db`.
   Renames in one directory are atomic on Android.
7. Delete the `.plain` files.

**Recovery at the next start**, before the 007 check:

| Files found                  | Meaning                     | Action                                    |
| ---------------------------- | --------------------------- | ----------------------------------------- |
| `.enc`, no `.plain`          | stopped before the swap     | delete `.enc`, migrate again later        |
| `.plain` and `nuqta-<id>.db` | swap done, clean-up not     | delete `.plain`                           |
| `.plain`, no `nuqta-<id>.db` | stopped between the renames | rename `.plain` back, migrate again later |

The side names never match the IR-1 pattern `^nuqta-<uuid>\.db$`, so they're never offered as
unknown stores. `deleteDbFiles` must also delete `.enc*` and `.plain*` files.

## Older builds after a downgrade

An older build sees a valid header and a supported version, opens the file with plain SQLite and
fails with an I/O error. Recommended: add a no-op migration 3 and treat "encrypted" as schema
version 3. Older builds (`SCHEMA_VERSION` 2) then show the existing "update required" screen and
never open the file.

## Losing the key

If SecureStore no longer has the key (for example, the Android Keystore was reset) while the
header says the store is encrypted, the store can't be read again. Proposal: show the existing
`unreadable` screen, plus a "Start again from the server" action. Because the outbox can't be
counted, it uses the same unknown-count confirmations as removing an unreadable inactive store,
and says that changes not yet synced will be lost. Nothing is deleted without that choice.

## Build and cost

- `app.json`: `["expo-sqlite", { "useSQLCipher": true }]`, then a new native build. Unencrypted
  stores still open with the SQLCipher library, which is what makes step 4 possible.
- APK size grows by the SQLCipher library and its crypto code for each ABI. Measure it.
- SQLCipher adds work on every page read and write. Measure the list screens on the 2,000-row
  test account.

## What tests can cover, and what needs a phone

Jest runs the store on `node:sqlite`, which has no SQLCipher. Jest can cover the recovery table
(fake file system), the reserved-byte check (small header fixtures) and the key's
create/read-back/delete order. The rest needs a device build:

1. Install over the current build with an account that has unsynced changes made offline. The
   records are there, and the changes sync once online.
2. Kill the app during the migration on a large account, then reopen. It recovers by the table
   above.
3. Copy the store off the phone (`run-as`). The header is readable and no record text appears
   in the rest of the file.
4. Sign out and keep, switch accounts, remove an inactive store. Files and key are both gone.
5. Install the previous build over it. It shows "update required" and the files are unchanged.
6. Simulate a lost key in a dev build. The unreadable screen and its confirmations show.
7. APK size and list-screen timing, before and after.

## Decisions for the owner

1. Approve the 64-byte plaintext header approach.
2. Approve treating encryption as schema version 3 for downgrade safety.
3. Approve the lost-key "Start again from the server" path and its wording.
4. Confirm this lands after PR #26.
