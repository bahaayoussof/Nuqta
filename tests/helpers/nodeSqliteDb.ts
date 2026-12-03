// `Db` adapter over Node's built-in `node:sqlite` (research R15): real SQL and transactions in Jest
// without a native module. One connection; a promise queue keeps calls made outside a running
// exclusive transaction from leaking into it, as expo-sqlite's separate-connection transaction does.
import { DatabaseSync } from 'node:sqlite';

import type { Db, SqlParam } from '@/services/local/db';

export type NodeSqliteDb = Db & { close(): void };

export function openNodeSqliteDb(path = ':memory:'): NodeSqliteDb {
  const raw = new DatabaseSync(path);
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const next = queue.then(fn);
    queue = next.catch(() => undefined);
    return next;
  };

  const direct: Db = {
    async execAsync(sql) {
      raw.exec(sql);
    },
    async runAsync(sql, params: SqlParam[] = []) {
      const r = raw.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowId: Number(r.lastInsertRowid) };
    },
    async getAllAsync<T>(sql: string, params: SqlParam[] = []) {
      return raw.prepare(sql).all(...params) as T[];
    },
    withExclusiveTransactionAsync() {
      throw new Error('nested transactions are not supported');
    },
  };

  return {
    execAsync: (sql) => serial(() => direct.execAsync(sql)),
    runAsync: (sql, params) => serial(() => direct.runAsync(sql, params)),
    getAllAsync: <T>(sql: string, params?: SqlParam[]) =>
      serial(() => direct.getAllAsync<T>(sql, params)),
    withExclusiveTransactionAsync: (fn) =>
      serial(async () => {
        raw.exec('BEGIN EXCLUSIVE');
        try {
          await fn(direct);
          raw.exec('COMMIT');
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      }),
    close: () => raw.close(),
  };
}
