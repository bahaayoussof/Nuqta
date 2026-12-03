// T035 (US4, testing-plan A9): a server check violation (`23514`) blocks only its record with
// `validation`; the record keeps its local values and other records still sync. A new edit of the
// blocked record replaces the blocked change (its changed fields merged in, new values win), goes
// back to `pending` and is confirmed; discard restores the last confirmed values.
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

const outbox = () =>
  db.getAllAsync<{
    entity_id: string;
    kind: string;
    payload: string;
    state: string;
    last_error: string | null;
  }>('SELECT * FROM outbox ORDER BY seq');

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  fakePersons.reset();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
  await store.writeChange('person', 'create', X, person('X'));
  await store.writeChange('person', 'create', Y, person('Y'));
  engine.start(store);
  await engine.syncUntilIdle();
});

afterEach(() => {
  engine.stop();
  db.close();
});

test('23514 → blocked validation for that record only; it keeps its local values, the other syncs', async () => {
  await store.writeChange('person', 'update', Y, { notes: ' bad ' }); // fails notes_check
  await store.writeChange('person', 'update', X, { notes: 'fine' });
  await engine.syncUntilIdle();

  expect(await store.get('person', Y)).toMatchObject({ notes: ' bad ', sync_state: 'blocked' });
  expect(await outbox()).toMatchObject([
    { entity_id: Y, state: 'blocked', last_error: 'validation' },
  ]);
  expect(await store.get('person', X)).toMatchObject({ notes: 'fine', sync_state: 'synced' });
  expect(fakePersons.rows.get(X)?.notes).toBe('fine');
  expect(fakePersons.rows.get(Y)?.notes).toBeNull(); // nothing invalid reached the server
});

test('editing the blocked record replaces the blocked change (new values win) → pending → confirmed', async () => {
  await store.writeChange('person', 'update', Y, { notes: ' bad ', phone: '01012345678' });
  await engine.syncUntilIdle();
  expect((await store.get('person', Y))?.sync_state).toBe('blocked');

  await store.writeChange('person', 'update', Y, { notes: 'good', name: 'Y2' });
  const ops = await outbox();
  expect(ops).toHaveLength(1); // merged into the blocked op, not appended
  expect(ops[0]).toMatchObject({ state: 'pending', last_error: null });
  expect(JSON.parse(ops[0]!.payload)).toEqual({ notes: 'good', phone: '01012345678', name: 'Y2' });
  expect((await store.get('person', Y))?.sync_state).toBe('pending');

  await engine.syncUntilIdle();
  expect(await outbox()).toEqual([]);
  expect(await store.get('person', Y)).toMatchObject({
    name: 'Y2',
    notes: 'good',
    phone: '01012345678',
    sync_state: 'synced',
  });
  expect(fakePersons.rows.get(Y)).toMatchObject({
    name: 'Y2',
    notes: 'good',
    phone: '01012345678',
  });
});

test('a blocked create is fixed by an edit and then created once', async () => {
  await store.writeChange('person', 'create', Z, { ...person(' Z '), notes: null }); // name_check
  await engine.syncUntilIdle();
  expect((await store.get('person', Z))?.sync_state).toBe('blocked');
  expect(fakePersons.rows.has(Z)).toBe(false);

  await store.writeChange('person', 'update', Z, { name: 'Z' });
  expect(await outbox()).toMatchObject([{ entity_id: Z, kind: 'create', state: 'pending' }]);
  await engine.syncUntilIdle();
  expect(fakePersons.rows.get(Z)).toMatchObject({ name: 'Z', user_id: 'user-a' });
  expect((await store.get('person', Z))?.sync_state).toBe('synced');
});

test('discard restores the last confirmed values; a never-confirmed create disappears', async () => {
  await store.writeChange('person', 'update', Y, { notes: ' bad ' });
  await store.writeChange('person', 'create', Z, person(' Z '));
  await engine.syncUntilIdle();
  expect((await outbox()).map((o) => o.state)).toEqual(['blocked', 'blocked']);

  await store.discard(Y);
  await store.discard(Z);
  expect(await outbox()).toEqual([]);
  expect(await store.get('person', Y)).toMatchObject({
    name: 'Y',
    notes: null,
    sync_state: 'synced',
  });
  expect(await store.get('person', Z)).toBeNull();
  expect(fakePersons.rows.get(Y)?.notes).toBeNull();
});
