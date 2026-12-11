// A full pull writes only what changed: 2 reads per table (held versions, ids with queued changes),
// then an upsert per row whose server version differs. Unchanged rows are not written; rows with
// queued local changes are still skipped. Device: ~2,000 unchanged transactions held the write lock
// for ~15 s (followup-006-discard-confirm-noop).
import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import type { Db } from '@/services/local/db';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const row = (n: number, version: number, name = `P${n}`) => ({
  id: id(n),
  name,
  phone: null,
  relationship: null,
  notes: null,
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: `2026-12-0${version}T00:00:00Z`,
  version,
  last_op_id: null,
});

let db: NodeSqliteDb;
let store: AccountStore;
/** Statements run inside the store's exclusive transactions since the last `reset`. */
let reads: string[] = [];
let writes: string[] = [];

beforeEach(async () => {
  const inner = openNodeSqliteDb();
  db = inner;
  const counted: Db = {
    ...inner,
    withExclusiveTransactionAsync: (fn) =>
      inner.withExclusiveTransactionAsync((tx) =>
        fn({
          ...tx,
          getAllAsync: (sql, params) => {
            reads.push(sql);
            return tx.getAllAsync(sql, params);
          },
          runAsync: (sql, params) => {
            writes.push(sql);
            return tx.runAsync(sql, params);
          },
        }),
      ),
  };
  store = await createAccountStore(counted, 'user-a');
  await store.applyPull('person', [row(1, 1), row(2, 1), row(3, 1)]);
  reads = [];
  writes = [];
});

afterEach(() => db.close());

const upserts = () => writes.filter((s) => /INSERT INTO persons/.test(s)).length;

test('unchanged rows are not written; the table costs 2 reads', async () => {
  const before = await db.getAllAsync('SELECT * FROM persons ORDER BY id');
  await store.applyPull('person', [row(1, 1), row(2, 1), row(3, 1)]);
  expect(upserts()).toBe(0);
  expect(writes).toEqual([]);
  expect(reads).toHaveLength(2);
  expect(await db.getAllAsync('SELECT * FROM persons ORDER BY id')).toEqual(before);
});

test('a changed row (new server version) is written', async () => {
  await store.applyPull('person', [row(1, 2, 'P1 renamed'), row(2, 1), row(3, 1)]);
  expect(upserts()).toBe(1);
  expect(await store.get('person', id(1))).toMatchObject({
    name: 'P1 renamed',
    server_version: 2,
    sync_state: 'synced',
  });
});

test('a row with queued local changes is still skipped, even when the server changed it', async () => {
  await store.writeChange('person', 'update', id(2), { name: 'mine' });
  reads = [];
  writes = [];
  await store.applyPull('person', [row(1, 1), row(2, 5, 'server'), row(3, 1)]);
  expect(upserts()).toBe(0);
  expect(await store.get('person', id(2))).toMatchObject({ name: 'mine', server_version: 1 });
});

test('mixed table: each row behaves on its own', async () => {
  await store.writeChange('person', 'update', id(3), { name: 'mine' }); // queued
  await store.applyPull('person', [row(1, 1)]); // drop the counts from the setup writes
  reads = [];
  writes = [];

  await store.applyPull('person', [
    row(1, 1), // unchanged → skipped
    row(2, 3, 'P2 v3'), // changed → written
    row(3, 4, 'server'), // queued → skipped
    row(4, 1, 'P4 new'), // not on the device → written
  ]);

  expect(upserts()).toBe(2);
  expect(reads).toHaveLength(2);
  expect(await store.get('person', id(1))).toMatchObject({ name: 'P1', server_version: 1 });
  expect(await store.get('person', id(2))).toMatchObject({ name: 'P2 v3', server_version: 3 });
  expect(await store.get('person', id(3))).toMatchObject({ name: 'mine', server_version: 1 });
  expect(await store.get('person', id(4))).toMatchObject({
    name: 'P4 new',
    server_version: 1,
    sync_state: 'synced',
  });
});

test('returns the number of rows written, so the sync engine can skip a refetch when it is 0', async () => {
  expect(await store.applyPull('person', [])).toBe(0);
  expect(await store.applyPull('person', [row(1, 1), row(2, 1), row(3, 1)])).toBe(0);
  expect(await store.applyPull('person', [row(1, 2), row(2, 1), row(4, 1)])).toBe(2);
});
