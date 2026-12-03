// T031 (US2, testing-plan A5): per-record request order is the order of the user's changes, even
// interleaved with another record's changes; the server ends at the last change.
import { AppState } from 'react-native';

import { createAccountStore } from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const mockRequests: string[] = [];

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        if (table === 'occasions') return occasions.supabase.from(table);
        const builder = persons.supabase.from(table);
        return {
          select: builder.select,
          insert: (payload: { id: string }) => {
            mockRequests.push(`insert ${payload.id}`);
            return builder.insert(payload);
          },
          update: (payload: Record<string, unknown>) => {
            mockRequests.push(`update ${Object.keys(payload).sort().join(',')}`);
            return builder.update(payload);
          },
        };
      },
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
      },
    },
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const Y = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

test('create→update→archive of X interleaved with Y updates keeps per-record order', async () => {
  fakePersons.reset();
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');

  await store.writeChange('person', 'create', X, person('X0'));
  await store.writeChange('person', 'create', Y, person('Y0'));
  await store.writeChange('person', 'update', Y, { name: 'Y1' });
  await store.writeChange('person', 'update', X, { name: 'X1' });
  await store.writeChange('person', 'update', Y, { phone: '01012345678' });
  await store.writeChange('person', 'archive', X, {});
  await store.writeChange('person', 'update', Y, { name: 'Y2' });

  const engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle();
  engine.stop();

  const xRequests = fakePersons.updates.filter((u) => u.id === X).map((u) => u.columns.sort().join(','));
  const yRequests = fakePersons.updates.filter((u) => u.id === Y).map((u) => u.columns.sort().join(','));
  expect(mockRequests.indexOf(`insert ${X}`)).toBeLessThan(mockRequests.indexOf(`insert ${Y}`));
  expect(xRequests).toEqual(['last_op_id,name', 'archived_at,last_op_id']); // update, then archive
  expect(yRequests).toEqual(['last_op_id,name', 'last_op_id,phone', 'last_op_id,name']);

  expect(fakePersons.rows.get(X)).toMatchObject({ name: 'X1', version: 3 });
  expect(fakePersons.rows.get(X)?.archived_at).not.toBeNull();
  expect(fakePersons.rows.get(Y)).toMatchObject({ name: 'Y2', phone: '01012345678', version: 4 });
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  db.close();
});
