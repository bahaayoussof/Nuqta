// T030 (US2, testing-plan A4): a write applied on the server whose response was lost is never
// applied twice — create, update and archive; an op cut off mid-send is resent once after reopen.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import { sendOp } from '@/services/sync/remote';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) =>
        table === 'persons' ? persons.supabase.from(table) : occasions.supabase.from(table),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
        refreshSession: async () => ({ data: {}, error: { message: 'rejected' } }),
      },
    },
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };

let db: NodeSqliteDb;
let store: AccountStore;
let engine: ReturnType<typeof createSyncEngine>;

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  fakePersons.reset();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle();
});

afterEach(() => {
  engine.stop();
  db.close();
});

/** Two runs: the first loses the response (network), the second retries (backoff ignored). */
async function sendLosingFirstResponse() {
  fakePersons.applyThenDrop();
  await engine.syncUntilIdle();
  await engine.syncUntilIdle();
}

test('create: applied then response lost → retry confirms the same row, no duplicate', async () => {
  await store.writeChange('person', 'create', P, person);
  await sendLosingFirstResponse();
  expect(fakePersons.rows.size).toBe(1);
  expect(fakePersons.rows.get(P)).toMatchObject({ version: 1 });
  expect(await store.get('person', P)).toMatchObject({ sync_state: 'synced', server_version: 1 });
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
});

test('update: applied then response lost → exactly one version bump', async () => {
  await store.writeChange('person', 'create', P, person);
  await engine.syncUntilIdle();
  await store.writeChange('person', 'update', P, { phone: '01012345678' });
  await sendLosingFirstResponse();
  expect(fakePersons.rows.get(P)).toMatchObject({ phone: '01012345678', version: 2 });
  expect(fakePersons.updates.filter((u) => u.id === P)).toHaveLength(2); // sent twice, applied once
  expect(await store.get('person', P)).toMatchObject({ sync_state: 'synced', server_version: 2 });
});

test('archive: applied then response lost → archived once, confirmed', async () => {
  await store.writeChange('person', 'create', P, person);
  await engine.syncUntilIdle();
  await store.writeChange('person', 'archive', P, {});
  await sendLosingFirstResponse();
  const row = fakePersons.rows.get(P)!;
  expect(row.archived_at).not.toBeNull();
  expect(row.version).toBe(2);
  expect(await store.get('person', P)).toMatchObject({ sync_state: 'synced' });
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
});

// --- 006 T032b: transactions (FR-019a–f, SC-006) -------------------------------------------------

describe('transactions (006)', () => {
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const tx = {
    person_id: P,
    occasion_id: null,
    direction: 'PAID',
    amount_minor: 2500,
    transaction_date: '2026-12-01',
    note: null,
  };
  const drop = async () => {
    fakeTransactions.applyThenDrop();
    await engine.syncUntilIdle();
    await engine.syncUntilIdle();
  };

  beforeEach(async () => {
    await store.writeChange('person', 'create', P, person);
    await engine.syncUntilIdle();
  });

  test('create: response lost → one row, confirmed', async () => {
    await store.writeChange('transaction', 'create', T, tx);
    await drop();
    expect(fakeTransactions.rows.size).toBe(1);
    expect(await store.get('transaction', T)).toMatchObject({ sync_state: 'synced', server_version: 1 });
  });

  test('edit: response lost → one version bump, amount set once (absolute, never added)', async () => {
    await store.writeChange('transaction', 'create', T, tx);
    await engine.syncUntilIdle();
    await store.writeChange('transaction', 'update', T, { amount_minor: 4000 });
    await drop();
    expect(fakeTransactions.rows.get(T)).toMatchObject({ amount_minor: 4000, version: 2 });
    expect(await store.get('transaction', T)).toMatchObject({ sync_state: 'synced', server_version: 2 });
  });

  test('delete: response lost → archived once, confirmed', async () => {
    await store.writeChange('transaction', 'create', T, tx);
    await engine.syncUntilIdle();
    await store.writeChange('transaction', 'archive', T, {});
    await drop();
    expect(fakeTransactions.rows.get(T)).toMatchObject({ version: 2 });
    expect(fakeTransactions.rows.get(T)?.archived_at).not.toBeNull();
    expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  });
});

test('op in flight when the app died → reset at reopen, resent once, one row', async () => {
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-idem-')), 'a.db');
  const first = openNodeSqliteDb(file);
  const before = await createAccountStore(first, 'user-a');
  await before.writeChange('person', 'create', P, person);
  const [op] = await before.nextOps();
  await before.markInFlight(op!);
  await sendOp(op!, null, 'user-a'); // reached the server; the app dies before recording it
  first.close();

  const reopened = openNodeSqliteDb(file);
  const after = await createAccountStore(reopened, 'user-a'); // resetInFlight
  expect((await after.nextOps()).map((o) => o.op_id)).toEqual([op!.op_id]);
  const other = createSyncEngine();
  other.start(after);
  await other.syncUntilIdle();
  other.stop();

  expect(fakePersons.rows.size).toBe(1);
  expect(await after.get('person', P)).toMatchObject({ sync_state: 'synced' });
  expect(await reopened.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  reopened.close();
});
