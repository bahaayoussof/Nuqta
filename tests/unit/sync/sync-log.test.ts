// T017 / FR-036: every send outcome is logged without field values (sync_log + __DEV__ console).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { createAccountStore } from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    from: (table: string) =>
      table === 'persons'
        ? jest.requireActual('../../helpers/fakePersonsBackend').fakePersons.supabase.from(table)
        : jest
            .requireActual('../../helpers/fakeOccasionsBackend')
            .fakeOccasions.supabase.from(table),
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
      refreshSession: async () => ({ data: {}, error: null }),
    },
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const SECRET = 'Secret Name 0109876543';

test('log rows and dev console carry ids and outcomes only', async () => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
  await AsyncStorage.clear();
  fakePersons.reset();
  const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  await store.writeChange('person', 'create', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', {
    name: SECRET,
    phone: null,
    relationship: null,
    notes: SECRET,
  });
  await store.writeChange('person', 'create', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', {
    name: ` ${SECRET} `, // rejected by the server check → blocked validation
    phone: null,
    relationship: null,
    notes: null,
  });
  const engine = createSyncEngine();
  engine.start(store);
  await engine.syncUntilIdle();
  engine.stop();

  const rows = await db.getAllAsync<Record<string, unknown>>(
    "SELECT * FROM sync_log WHERE kind <> 'pull' ORDER BY id",
  );
  expect(rows.map((r) => [r.kind, r.outcome])).toEqual([
    ['create', 'confirmed'],
    ['create', 'validation'],
  ]);
  expect(JSON.stringify(rows)).not.toContain('Secret');
  expect(log).toHaveBeenCalled();
  expect(JSON.stringify(log.mock.calls)).not.toContain('Secret');
  log.mockRestore();
  db.close();
});
