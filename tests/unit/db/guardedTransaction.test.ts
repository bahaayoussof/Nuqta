// expo-sqlite runs every exclusive transaction on a new connection without the open pragmas, so
// foreign keys are off there (review Dec 24). `guardedTransaction` checks the keys by hand: a
// transaction that adds an orphan rolls back, one on a store that already had one still commits.
import { guardedTransaction, LocalStoreError } from '@/services/db/db';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

let db: NodeSqliteDb;

beforeEach(async () => {
  db = openNodeSqliteDb();
  // As on the phone's transaction connection.
  await db.execAsync(`
    PRAGMA foreign_keys = OFF;
    CREATE TABLE persons (id TEXT PRIMARY KEY);
    CREATE TABLE transactions (
      id TEXT PRIMARY KEY,
      person_id TEXT NOT NULL REFERENCES persons(id) DEFERRABLE INITIALLY DEFERRED
    );
    INSERT INTO persons VALUES ('p1');
  `);
});

afterEach(() => db.close());

const count = async () =>
  (await db.getAllAsync<{ n: number }>('SELECT count(*) AS n FROM transactions'))[0].n;

test('a transaction that leaves an orphan fails and writes nothing', async () => {
  await expect(
    db.withExclusiveTransactionAsync((tx) =>
      guardedTransaction(tx, async (t) => {
        await t.runAsync("INSERT INTO transactions VALUES ('t1', 'p1')");
        await t.runAsync("INSERT INTO transactions VALUES ('t2', 'nobody')");
      }),
    ),
  ).rejects.toEqual(new LocalStoreError('orphaned_references'));
  expect(await count()).toBe(0);
});

test('a store that already holds an orphan stays writable', async () => {
  await db.execAsync("INSERT INTO transactions VALUES ('old', 'gone')");
  await db.withExclusiveTransactionAsync((tx) =>
    guardedTransaction(tx, (t) =>
      t.runAsync("INSERT INTO transactions VALUES ('t1', 'p1')").then(),
    ),
  );
  expect(await count()).toBe(2);
});

test('secure_delete is turned on inside the transaction', async () => {
  let value = -1;
  await db.withExclusiveTransactionAsync((tx) =>
    guardedTransaction(tx, async (t) => {
      value = (await t.getAllAsync<{ secure_delete: number }>('PRAGMA secure_delete'))[0]
        .secure_delete;
    }),
  );
  expect(value).toBe(1);
});
