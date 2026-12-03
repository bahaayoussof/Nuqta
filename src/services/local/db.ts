// Local SQLite access (004 Offline-First). `Db` is the subset of expo-sqlite's `SQLiteDatabase`
// the store and sync engine use; tests pass a `node:sqlite` adapter (tests/helpers/nodeSqliteDb.ts).
import * as SQLite from 'expo-sqlite';

export type LocalStoreErrorCategory = 'upgrade_failed' | 'owner_mismatch' | 'storage_full' | 'io';

export class LocalStoreError extends Error {
  constructor(
    readonly category: LocalStoreErrorCategory,
    readonly cause?: unknown,
  ) {
    super(`local store: ${category}`);
    this.name = 'LocalStoreError';
  }
}

export type SqlParam = string | number | null;

export type RunResult = { changes: number; lastInsertRowId: number };

export type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<RunResult>;
  getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  withExclusiveTransactionAsync(fn: (txn: Db) => Promise<void>): Promise<void>;
};

export type OpenDb = Db & { closeAsync(): Promise<void> };

export const OPEN_PRAGMAS =
  'PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;';

const wrap = (db: SQLite.SQLiteDatabase): Db => ({
  execAsync: (sql) => db.execAsync(sql),
  runAsync: (sql, params = []) => db.runAsync(sql, params),
  getAllAsync: (sql, params = []) => db.getAllAsync(sql, params),
  withExclusiveTransactionAsync: (fn) => db.withExclusiveTransactionAsync((txn) => fn(wrap(txn))),
});

/** Opens (creating if missing) `fileName` in expo-sqlite's default directory. */
export async function openDb(fileName: string): Promise<OpenDb> {
  const db = await SQLite.openDatabaseAsync(fileName);
  await db.execAsync(OPEN_PRAGMAS);
  return guardClose(wrap(db), () => db.closeAsync());
}

/**
 * Closing while a statement is in flight finalizes it twice: a native SIGSEGV in
 * `exsqlite3_finalize` (seen on Android at sign-out). Close waits for what is running; anything
 * called after it rejects, so a late caller (status poll, a stopped engine's run) only gets an error.
 */
export function guardClose(db: Db, close: () => Promise<void>): OpenDb {
  let active = 0;
  let closing: Promise<void> | null = null;
  let drained: (() => void) | null = null;

  const tracked = <T>(run: () => Promise<T>): Promise<T> => {
    if (closing) return Promise.reject(new LocalStoreError('io', new Error('database closed')));
    active += 1;
    return run().finally(() => {
      active -= 1;
      if (active === 0) drained?.();
    });
  };

  return {
    execAsync: (sql) => tracked(() => db.execAsync(sql)),
    runAsync: (sql, params) => tracked(() => db.runAsync(sql, params)),
    getAllAsync: <T>(sql: string, params?: SqlParam[]) =>
      tracked(() => db.getAllAsync<T>(sql, params)),
    withExclusiveTransactionAsync: (fn) => tracked(() => db.withExclusiveTransactionAsync(fn)),
    closeAsync: () => {
      closing ??= (async () => {
        if (active > 0) await new Promise<void>((resolve) => (drained = resolve));
        await close();
      })();
      return closing;
    },
  };
}

/**
 * Deletes `fileName` with its `-wal` / `-shm`. expo-sqlite's delete removes only the main file
 * (and throws if it is missing or open), so the WAL is checkpointed and the journal switched to
 * DELETE first — SQLite then removes both side files itself. Idempotent: a missing file is
 * created empty and deleted. The caller closes its own handle first.
 */
export async function deleteDb(fileName: string): Promise<void> {
  const db = await SQLite.openDatabaseAsync(fileName);
  try {
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
    // SQLite answers with the mode in effect and does not throw when it cannot leave WAL (e.g.
    // another connection is open): deleting now would orphan -wal/-shm. Fail instead, so the
    // removal marker stays and the removal is retried at the next start.
    const [row] = await db.getAllAsync<{ journal_mode: string }>('PRAGMA journal_mode = DELETE');
    if (row?.journal_mode?.toLowerCase() !== 'delete') {
      throw new LocalStoreError('io', new Error(`journal_mode still ${row?.journal_mode}`));
    }
  } finally {
    await db.closeAsync();
  }
  await SQLite.deleteDatabaseAsync(fileName);
}
