// The one-time move of a notebook from the account-based build (`nuqta-<user id>.db`, with sync
// columns and a newer schema version) into this build's `nuqta.db`, on real SQLite files.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

import { openStoreGate, storeGateStateOf } from '@/features/startup/useStoreGate';
import { isStarted } from '@/services/backup/deviceState';
import { LocalStoreError } from '@/services/db/db';
import { findLegacyStoreFile, importLegacyStore } from '@/services/db/legacyStore';
import {
  closeLocalStore,
  createLocalStore,
  currentStoreOrNull,
  openLocalStore,
  STORE_FILE,
} from '@/services/db/localStore';
import { listPersonsPage } from '@/services/persons/personsRepository';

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

it('a brought-over notebook gets normalized search text, so the tab finds it', async () => {
  writeLegacyNotebook(USER, 'أمل');

  await openLocalStore();

  // The old build has no search columns: the import copies the text and backfills the fold.
  const page = await listPersonsPage({ query: 'امل' });
  expect(page.items.map((p) => p.name)).toEqual(['أمل']);
  expect(page.total).toBe(1);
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

it('a failed copy is a retryable error (M4): the old file stays intact and nothing opens empty', async () => {
  writeFileSync(join(mockDir, `nuqta-${USER}.db`), 'not a database');

  const error = await openLocalStore().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('legacy_import_failed');
  // The old file is untouched, so the next start retries instead of opening an empty ledger.
  expect(readFileSync(join(mockDir, `nuqta-${USER}.db`), 'utf8')).toBe('not a database');
  expect(currentStoreOrNull()).toBeNull();
  const retry = await openLocalStore().catch((e: unknown) => e);
  expect(retry).toBeInstanceOf(LocalStoreError);
  expect((retry as LocalStoreError).category).toBe('legacy_import_failed');
});

it('a legacy notebook whose tables miss a column this build needs fails the same way, file intact', async () => {
  const legacy = new DatabaseSync(join(mockDir, `nuqta-${USER}.db`));
  legacy.exec(`
    create table persons (id text primary key, name text not null, phone text, relationship text,
      archived_at text, created_at text not null, updated_at text not null);
    pragma user_version = 4;
  `);
  legacy
    .prepare(
      `insert into persons (id, name, created_at, updated_at) values ('p1', 'Amal', 'c', 'u')`,
    )
    .run();
  legacy.close();

  const error = await openLocalStore().catch((e: unknown) => e);
  expect(error).toBeInstanceOf(LocalStoreError);
  expect((error as LocalStoreError).category).toBe('legacy_import_failed');
  // The old notebook is untouched: its rows are still there for the next try.
  const check = new DatabaseSync(join(mockDir, `nuqta-${USER}.db`));
  expect(check.prepare('SELECT id, name FROM persons').all()).toEqual([{ id: 'p1', name: 'Amal' }]);
  check.close();
});

it('a brought-over notebook skips the start screen; an empty one still shows it', async () => {
  expect(await openStoreGate()).toEqual({ started: false });
  await closeLocalStore();
  writeLegacyNotebook(USER, 'Amal');

  expect(await openStoreGate()).toEqual({ started: true });
  expect(await isStarted()).toBe(true);
});

// --- the gate state for a failed import (M4) ----------------------------------------------------

describe('storeGateStateOf', () => {
  test.each([
    ['legacy_import_failed', 'legacy_import_failed'],
    ['newer_schema', 'update_required'],
    ['unreadable', 'unreadable'],
    ['upgrade_failed', 'upgrade_failed'],
    ['storage_full', 'storage_full'],
  ] as const)('%s → %s', (category, state) => {
    expect(storeGateStateOf(new LocalStoreError(category))).toBe(state);
  });

  test('anything else → failed', () => {
    for (const category of [
      'io',
      'owner_mismatch',
      'orphaned_references',
      'invalid_data',
    ] as const) {
      expect(storeGateStateOf(new LocalStoreError(category))).toBe('failed');
    }
    expect(storeGateStateOf(new Error('boom'))).toBe('failed');
    expect(storeGateStateOf(null)).toBe('failed');
  });
});

// Audit Dec 24, #22: people the user deleted by hand came back at the next start.
it('a notebook the user emptied by hand stays empty', async () => {
  writeLegacyNotebook(USER, 'Amal');
  let store = await openLocalStore();
  for (const kind of ['transaction', 'occasion', 'person'] as const)
    for (const { id } of await store.list(kind)) await store.remove(kind, id);
  expect(await store.counts()).toEqual({ persons: 0, occasions: 0, transactions: 0 });

  await closeLocalStore();
  store = await openLocalStore();
  expect(await store.counts()).toEqual({ persons: 0, occasions: 0, transactions: 0 });
});
