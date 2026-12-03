// T032 (US2): a 500-op queue drains completely, in the order the changes were made.
import { AppState } from 'react-native';

import { createAccountStore } from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) =>
        table === 'persons' ? persons.supabase.from(table) : occasions.supabase.from(table),
      auth: {
        getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
      },
    },
  };
});
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('500 ops (250 creates + 250 updates) drain, order kept', async () => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
  fakePersons.reset();
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  for (let n = 0; n < 250; n += 1) {
    await store.writeChange('person', 'create', id(n), {
      name: `P${n}`,
      phone: null,
      relationship: null,
      notes: null,
    });
  }
  for (let n = 0; n < 250; n += 1) {
    await store.writeChange('person', 'update', id(n), { name: `Q${n}` });
  }
  expect((await store.status()).pending).toBe(500);

  const engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle();
  engine.stop();

  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  expect([...fakePersons.rows.keys()]).toEqual(Array.from({ length: 250 }, (_, n) => id(n)));
  expect([...fakePersons.rows.values()].every((r, n) => r.name === `Q${n}` && r.version === 2)).toBe(
    true,
  );
  expect(fakePersons.updates.map((u) => u.id)).toEqual(Array.from({ length: 250 }, (_, n) => id(n)));
  db.close();
}, 60_000);
