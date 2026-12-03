// Device finding 2026-12-02: expo-sqlite's exclusive transaction uses its own connection without a
// busy timeout, so "database is locked" (engine writing on the main connection) failed user
// actions such as Keep mine. The rolled-back transaction is retried.
import { createAccountStore } from '@/services/local/accountStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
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
  const store = await createAccountStore(db, 'user-a');
  const real = db.withExclusiveTransactionAsync.bind(db);
  let failures = 2;
  db.withExclusiveTransactionAsync = (fn) => (failures-- > 0 ? Promise.reject(locked()) : real(fn));

  await store.writeChange('person', 'create', P, person);

  expect(failures).toBe(-1);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  expect(await store.ops(P)).toHaveLength(1);
  db.close();
});

test('other errors are not retried', async () => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  let calls = 0;
  db.withExclusiveTransactionAsync = () => {
    calls += 1;
    return Promise.reject(new Error('constraint failed'));
  };
  await expect(store.writeChange('person', 'create', P, person)).rejects.toThrow('constraint failed');
  expect(calls).toBe(1);
  db.close();
});
