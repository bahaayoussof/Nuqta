// The one-time move of a notebook from the account-based build (`nuqta-<user id>.db`, with sync
// columns and a newer schema version) into this build's `nuqta.db`, on real SQLite files.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { openStoreGate } from '@/features/store/useStoreGate';
import { isStarted } from '@/services/backup/deviceState';
import { findLegacyStoreFile, importLegacyStore } from '@/services/local/legacyStore';
import {
  closeLocalStore,
  createLocalStore,
  openLocalStore,
  STORE_FILE,
} from '@/services/local/localStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

let mockDir = '';

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) => {
    const db = jest
      .requireActual('../../helpers/nodeSqliteDb')
      .openNodeSqliteDb(jest.requireActual('node:path').join(mockDir, name));
    return { ...db, closeAsync: async () => db.close() };
  },
}));
jest.mock('expo-file-system', () =>
  jest.requireActual('../../helpers/nodeFsExpoFileSystem').nodeFsExpoFileSystem(() => mockDir),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const USER = '11111111-2222-4333-8444-555555555555';
const OTHER = '99999999-8888-4777-8666-555555555555';
const SYNC = `server_version integer null, sync_state text not null default 'synced',
  server_snapshot text null`;

/** A notebook as the account-based build left it (schema 4, sync columns, outbox, sync log). */
function writeLegacyNotebook(user: string, name: string, profile: string | null = null) {
  const db = new DatabaseSync(join(mockDir, `nuqta-${user}.db`));
  db.exec(`
    create table persons (id text primary key, name text not null, phone text, relationship text,
      notes text, archived_at text, created_at text not null, updated_at text not null, ${SYNC});
    create table occasions (id text primary key, title text not null, type text, occasion_date text,
      notes text, archived_at text, created_at text not null, updated_at text not null, ${SYNC});
    create table transactions (id text primary key, person_id text not null, occasion_id text,
      direction text not null, amount_minor integer not null, transaction_date text not null,
      note text, archived_at text, created_at text not null, updated_at text not null, ${SYNC});
    create table outbox (seq integer primary key, entity text, entity_id text, payload text);
    create table meta (id integer primary key, owner_user_id text not null, created_at integer,
      initialized_at integer, profile_json text null);
    create table sync_log (id integer primary key, at integer);
    pragma user_version = 4;
  `);
  const t = '2026-10-01T10:00:00.000Z';
  db.prepare(
    `insert into persons (id, name, phone, relationship, notes, archived_at, created_at,
     updated_at, sync_state) values ('p1', ?, null, 'friend', null, null, ?, ?, 'pending')`,
  ).run(name, t, t);
  db.prepare(
    `insert into persons (id, name, created_at, updated_at, archived_at)
     values ('p2', 'Gone', ?, ?, ?)`,
  ).run(t, t, t);
  db.prepare(
    `insert into occasions (id, title, type, occasion_date, created_at, updated_at)
     values ('o1', 'Wedding', 'wedding', '2026-09-01', ?, ?)`,
  ).run(t, t);
  db.prepare(
    `insert into transactions (id, person_id, occasion_id, direction, amount_minor,
     transaction_date, note, created_at, updated_at, server_version)
     values ('t1', 'p1', 'o1', 'PAID', 150000, '2026-09-01', 'gift', ?, ?, 7)`,
  ).run(t, t);
  db.prepare(
    'insert into meta (id, owner_user_id, created_at, profile_json) values (1, ?, 0, ?)',
  ).run(user, profile);
  db.close();
}

beforeEach(async () => {
  await closeLocalStore();
  mockDir = mkdtempSync(join(tmpdir(), 'nuqta-legacy-'));
  await AsyncStorage.clear();
});

afterEach(async () => {
  await closeLocalStore();
  rmSync(mockDir, { recursive: true, force: true });
});

it('brings the old notebook over on first open with its profile; records it only hid are deleted', async () => {
  writeLegacyNotebook(USER, 'Amal', JSON.stringify({ displayName: 'Zaki', currency: 'EGP' }));

  const store = await openLocalStore();

  // p2 was only hidden there and has no transactions: it is deleted for good on the way in.
  expect(await store.counts()).toEqual({ persons: 1, occasions: 1, transactions: 1 });
  expect(await store.deletedCount()).toBe(1);
  expect((await store.list('person')).map((p) => p.name)).toEqual(['Amal']);
  const [t] = await store.list('transaction');
  expect(t).toMatchObject({ id: 't1', person_id: 'p1', amount_minor: 150000, note: 'gift' });
  expect(await store.profile()).toEqual({ displayName: 'Zaki', currency: 'EGP' });
  // The old file stays where it was.
  expect(readdirSync(mockDir)).toContain(`nuqta-${USER}.db`);
});

it('copies only once: a notebook that already holds data is left as it is', async () => {
  writeLegacyNotebook(USER, 'Amal');
  let store = await openLocalStore();
  await store.remove('person', 'p1', { keepTransactions: true });
  await closeLocalStore();

  store = await openLocalStore();

  expect((await store.list('person')).map((p) => p.name)).toEqual([]);
  expect(await store.counts()).toEqual({ persons: 1, occasions: 1, transactions: 1 });
});

it("doesn't touch a notebook that was started in this build", async () => {
  const db = openNodeSqliteDb(join(mockDir, STORE_FILE));
  const fresh = await createLocalStore(db);
  await fresh.writeChange('person', 'create', 'n1', { name: 'Nour' });
  db.close();
  writeLegacyNotebook(USER, 'Amal');

  const store = await openLocalStore();

  expect((await store.list('person')).map((p) => p.name)).toEqual(['Nour']);
});

it('picks the account that was open when the phone holds several old notebooks', async () => {
  writeLegacyNotebook(USER, 'Amal');
  writeLegacyNotebook(OTHER, 'Basma');
  expect(await findLegacyStoreFile()).toBeNull();

  await AsyncStorage.setItem('nuqta.activeLocalAccount', OTHER);
  const store = await openLocalStore();

  expect((await store.list('person')).map((p) => p.name)).toEqual(['Basma']);
});

it('opens an empty notebook when there is no old one', async () => {
  const store = await openLocalStore();
  expect(await store.counts()).toEqual({ persons: 0, occasions: 0, transactions: 0 });
  expect(await importLegacyStore(store)).toBe(false);
});

it('an old notebook it cannot read leaves the store empty and opening still works', async () => {
  writeFileSync(join(mockDir, `nuqta-${USER}.db`), 'not a database');

  const store = await openLocalStore();

  expect(await store.counts()).toEqual({ persons: 0, occasions: 0, transactions: 0 });
});

it('a brought-over notebook skips the start screen; an empty one still shows it', async () => {
  expect(await openStoreGate()).toEqual({ started: false });
  await closeLocalStore();
  writeLegacyNotebook(USER, 'Amal');

  expect(await openStoreGate()).toEqual({ started: true });
  expect(await isStarted()).toBe(true);
});
