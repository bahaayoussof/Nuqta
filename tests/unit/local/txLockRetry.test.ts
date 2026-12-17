// Device finding 2026-12-02: expo-sqlite's exclusive transaction uses its own connection without a
// busy timeout, so "database is locked" failed user actions. The rolled-back transaction is
// retried; store work queued with `serial` (a backup snapshot, a merge) is waited for.
import { createLocalStore } from '@/services/local/localStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const locked = () =>
  Object.assign(new Error("Call to function 'NativeStatement.finalizeAsync' has been rejected."), {
    cause: new Error('Error code : database is locked'),
  });

test('a locked exclusive transaction is retried and the write lands once', async () => {
  const db = openNodeSqliteDb();
  const store = await createLocalStore(db);
  const real = db.withExclusiveTransactionAsync.bind(db);
  let failures = 2;
  db.withExclusiveTransactionAsync = (fn) => (failures-- > 0 ? Promise.reject(locked()) : real(fn));

  await store.writeChange('person', 'create', P, person);

  expect(failures).toBe(-1);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  expect(await db.getAllAsync('SELECT id FROM persons')).toHaveLength(1);
  db.close();
});

test('a user write waits for long store work queued before it instead of failing', async () => {
  const db = openNodeSqliteDb();
  const store = await createLocalStore(db);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  const work = store.serial(() => held);
  let saved = false;
  const write = store.writeChange('person', 'create', P, person).then(() => (saved = true));

  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(saved).toBe(false);
  release();
  await work;
  await write;
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  db.close();
});

test('other errors are not retried', async () => {
  const db = openNodeSqliteDb();
  const store = await createLocalStore(db);
  let calls = 0;
  db.withExclusiveTransactionAsync = () => {
    calls += 1;
    return Promise.reject(new Error('constraint failed'));
  };
  await expect(store.writeChange('person', 'create', P, person)).rejects.toThrow(
    'constraint failed',
  );
  expect(calls).toBe(1);
  db.close();
});
