// T023 (US1, testing-plan A2): a saved change survives close/reopen; a full disk saves nothing.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createAccountStore } from '@/services/local/accountStore';
import { type Db, LocalStoreError } from '@/services/local/db';
import { createPerson, PersonsRepositoryError } from '@/services/persons/personsRepository';

import { openLocalHarness } from '../../helpers/localStoreHarness';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };

test('write → close → reopen the same file → record and pending op present', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-dur-')), 'nuqta-a.db');
  const first = openNodeSqliteDb(file);
  await (await createAccountStore(first, 'user-a')).writeChange('person', 'create', P, person);
  first.close();

  const reopened = openNodeSqliteDb(file);
  const store = await createAccountStore(reopened, 'user-a');
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali', sync_state: 'pending' });
  expect(await store.status()).toMatchObject({ pending: 1, unsynchronized: 1 });
  reopened.close();
});

test('SQLITE_FULL from runAsync → writeChange rejects with storage_full, nothing saved', async () => {
  const raw = openNodeSqliteDb();
  const full = (tx: Db): Db => ({
    ...tx,
    runAsync: (sql, params) =>
      sql.includes('INSERT INTO outbox')
        ? Promise.reject(new Error('SQLITE_FULL: database or disk is full'))
        : tx.runAsync(sql, params),
  });
  const db: Db = { ...raw, withExclusiveTransactionAsync: (fn) => raw.withExclusiveTransactionAsync((tx) => fn(full(tx))) };
  const store = await createAccountStore(db, 'user-a');

  await expect(store.writeChange('person', 'create', P, person)).rejects.toMatchObject({
    category: 'storage_full',
  });
  expect(await store.get('person', P)).toBeNull();
  expect(await raw.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  raw.close();
});

test('repositories surface storage_full as their own category', async () => {
  const local = await openLocalHarness();
  jest.spyOn(local.store, 'writeChange').mockRejectedValueOnce(new LocalStoreError('storage_full'));
  const error = await createPerson(person).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(PersonsRepositoryError);
  expect((error as PersonsRepositoryError).category).toBe('storage_full');
  local.close();
});
