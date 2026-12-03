// T004 spike: node:sqlite loads under the jest-expo preset and the adapter commits / rolls back.
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

test('node:sqlite adapter runs SQL with exclusive transactions', async () => {
  const db = openNodeSqliteDb();
  await db.execAsync('CREATE TABLE t (v TEXT)');
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('INSERT INTO t (v) VALUES (?)', ['kept']);
  });
  await expect(
    db.withExclusiveTransactionAsync(async (tx) => {
      await tx.runAsync('INSERT INTO t (v) VALUES (?)', ['dropped']);
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  expect(await db.getAllAsync<{ v: string }>('SELECT v FROM t')).toEqual([{ v: 'kept' }]);
  db.close();
});
