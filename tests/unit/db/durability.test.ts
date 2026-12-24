// T023 (US1, testing-plan A2): a saved change survives close/reopen; a full disk saves nothing.
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type Db, LocalStoreError } from '@/services/db/db';
import { createLocalStore } from '@/services/db/localStore';
import { createPerson, PersonsRepositoryError } from '@/services/persons/personsRepository';

import { openLocalHarness } from '../../helpers/localStoreHarness';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };

test('write → close → reopen the same file → record present', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-dur-')), 'nuqta-a.db');
  const first = openNodeSqliteDb(file);
  await (await createLocalStore(first)).writeChange('person', 'create', P, person);
  first.close();

  const reopened = openNodeSqliteDb(file);
  const store = await createLocalStore(reopened);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  reopened.close();
});

test('SQLITE_FULL from runAsync → writeChange rejects with storage_full, nothing saved', async () => {
  const raw = openNodeSqliteDb();
  const full = (tx: Db): Db => ({
    ...tx,
    runAsync: (sql, params) =>
      sql.includes('INSERT INTO persons')
        ? Promise.reject(new Error('SQLITE_FULL: database or disk is full'))
        : tx.runAsync(sql, params),
  });
  const db: Db = {
    ...raw,
    withExclusiveTransactionAsync: (fn) => raw.withExclusiveTransactionAsync((tx) => fn(full(tx))),
  };
  const store = await createLocalStore(db);

  await expect(store.writeChange('person', 'create', P, person)).rejects.toMatchObject({
    category: 'storage_full',
  });
  expect(await store.get('person', P)).toBeNull();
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

test('leaving the app empties the write-ahead log, so the next start reads nothing (improvement 9)', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-dur-')), 'nuqta-a.db');
  const db = openNodeSqliteDb(file);
  await db.execAsync('PRAGMA journal_mode = WAL');
  const store = await createLocalStore(db);
  await store.writeChange('person', 'create', P, person);
  expect(statSync(`${file}-wal`).size).toBeGreaterThan(0);
  await store.foldLog();
  expect(statSync(`${file}-wal`).size).toBe(0);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  db.close();
});
