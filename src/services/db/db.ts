// Local SQLite access (004 Offline-First). `Db` is the subset of expo-sqlite's `SQLiteDatabase`
// the store and sync engine use; tests pass a `node:sqlite` adapter (tests/helpers/nodeSqliteDb.ts).
import * as SQLite from 'expo-sqlite';

export type LocalStoreErrorCategory =
  | 'upgrade_failed'
  | 'owner_mismatch'
  | 'storage_full'
  | 'io'
  | 'newer_schema'
  | 'unreadable'
  /** A legacy import failed: the old file is intact and the next start retries (M4). */
  | 'legacy_import_failed'
  /** A store or backup has a transaction pointing at a missing person or occasion (M5). */
  | 'orphaned_references'
  /** A store or backup row breaks the app's limits (M5/L9). */
  | 'invalid_data';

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

type RunResult = { changes: number; lastInsertRowId: number };

export type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SqlParam[]): Promise<RunResult>;
  getAllAsync<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  withExclusiveTransactionAsync(fn: (txn: Db) => Promise<void>): Promise<void>;
};

export type OpenDb = Db & { closeAsync(): Promise<void> };

export const OPEN_PRAGMAS =
  'PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;';

const foreignKeyViolations = async (txn: Db) =>
  (await txn.getAllAsync<{ n: number }>('SELECT count(*) AS n FROM pragma_foreign_key_check'))[0]
    ?.n ?? 0;

/**
 * Runs `fn` inside a transaction that expo-sqlite opened on a connection of its own.
 *
 * `withExclusiveTransactionAsync` opens a NEW native connection for every transaction (expo-sqlite
 * 58 `Transaction.createAsync`), and that connection gets none of `OPEN_PRAGMAS`: foreign keys and
 * `secure_delete` are off there, and every write of the app goes through it. `secure_delete` can
 * be turned on inside the transaction, so it is. `foreign_keys` can't (SQLite ignores the pragma
 * inside a transaction), so the keys are checked by hand instead: the transaction fails, and
 * rolls back, when it leaves more rows breaking a key than it found. Counting before and after,
 * not refusing any violation, keeps a store that already holds an orphan (written while the keys
 * were off) writable.
 */
export async function guardedTransaction(txn: Db, fn: (txn: Db) => Promise<void>): Promise<void> {
  await txn.execAsync('PRAGMA secure_delete = ON');
  const before = await foreignKeyViolations(txn);
  await fn(txn);
  if ((await foreignKeyViolations(txn)) > before) throw new LocalStoreError('orphaned_references');
}

const wrap = (db: SQLite.SQLiteDatabase): Db => ({
  execAsync: (sql) => db.execAsync(sql),
  runAsync: (sql, params = []) => db.runAsync(sql, params),
  getAllAsync: (sql, params = []) => db.getAllAsync(sql, params),
  withExclusiveTransactionAsync: (fn) =>
    db.withExclusiveTransactionAsync((txn) => guardedTransaction(wrap(txn), fn)),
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
