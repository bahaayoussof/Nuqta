// T032 (US2, FR-005, FR-019): a confirmation adopts the server row and re-applies only the fields
// later unsynchronized ops touched; a pull refreshes records without unsynchronized changes and
// leaves records with queued or blocked changes alone — and still runs while only blocked ops remain.
import { AppState } from 'react-native';

import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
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

const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const Y = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const Z = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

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
});

afterEach(() => {
  engine.stop();
  db.close();
});

test('confirm with a later unsynchronized op keeps only that op’s fields; the rest is the server row', async () => {
  await store.writeChange('person', 'create', X, person('Ali'));
  engine.start(store);
  await engine.syncUntilIdle();

  await store.writeChange('person', 'update', X, { name: 'Ali 2' }); // op 1
  await store.writeChange('person', 'update', X, { phone: '01012345678' }); // op 2, still queued
  const [op1] = await store.nextOps();
  // The server row after op 1, with a note added elsewhere at the same time.
  const serverRow = { ...fakePersons.rows.get(X)!, name: 'Ali 2', notes: 'from server', version: 2 };
  await store.confirm(op1!, serverRow);

  expect(await store.get('person', X)).toMatchObject({
    name: 'Ali 2',
    notes: 'from server', // not touched by op 2 → server value
    phone: '01012345678', // op 2 re-applied
    server_version: 2,
    sync_state: 'pending',
  });
});

test('pull refreshes synced records, never ones with queued or blocked changes', async () => {
  await store.writeChange('person', 'create', X, person('X'));
  await store.writeChange('person', 'create', Y, person('Y'));
  await store.writeChange('person', 'create', Z, person('Z'));
  engine.start(store);
  await engine.syncUntilIdle();

  // Another device edits all three; locally Y gets a queued edit and Z a blocked one.
  for (const id of [X, Y, Z]) fakePersons.bumpBehind(id, { notes: `remote ${id.slice(0, 1)}` });
  engine.stop();
  await store.writeChange('person', 'update', Y, { name: 'Y local' });
  await store.writeChange('person', 'update', Z, { name: ' bad ' }); // fails the check constraint
  const [, zOp] = await store.nextOps();
  await store.markBlocked(zOp!, 'validation');
  await store.writeChange('person', 'update', Y, { phone: '01012345678' });
  const yHead = (await store.nextOps())[0]!;
  await store.markBlocked(yHead, 'conflict'); // Y also blocked: nothing pending remains

  engine.start(store);
  await engine.syncUntilIdle();

  expect(await store.get('person', X)).toMatchObject({ notes: 'remote a', sync_state: 'synced' });
  expect(await store.get('person', Y)).toMatchObject({ name: 'Y local', notes: null });
  expect(await store.get('person', Z)).toMatchObject({ name: ' bad ', sync_state: 'blocked' });
  expect((await store.status()).blocked).toBeGreaterThan(0); // pull ran with only blocked ops left
});
