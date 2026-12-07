// 005 T078 (FR-018h, SC-014): queued transaction changes are held — never selected, timed, sent or
// pulled — while persons and occasions sync exactly as in 004.
import { AppState } from 'react-native';

import { createAccountStore } from '@/services/local/accountStore';
import * as remote from '@/services/sync/remote';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

const mockTables: string[] = [];

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        mockTables.push(table);
        return (table === 'occasions' ? occasions : persons).supabase.from(table);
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

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const T2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

test('transaction ops are held across many engine passes; persons and occasions sync', async () => {
  fakePersons.reset();
  fakeOccasions.reset();
  mockTables.length = 0;
  const sendSpy = jest.spyOn(remote, 'sendOp');
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');

  await store.writeChange('person', 'create', P, { name: 'Ali', phone: null, relationship: null, notes: null });
  await store.writeChange('transaction', 'create', T, {
    person_id: P,
    occasion_id: O,
    direction: 'RECEIVED',
    amount_minor: 100000,
    transaction_date: '2026-12-01',
    note: null,
  });
  await store.writeChange('occasion', 'create', O, { title: 'Wedding', type: 'wedding', occasion_date: null, notes: null });
  await store.writeChange('transaction', 'update', T, { amount_minor: 5000 });
  await store.writeChange('transaction', 'create', T2, {
    person_id: P,
    occasion_id: null,
    direction: 'PAID',
    amount_minor: 1,
    transaction_date: '2026-12-02',
    note: null,
  });
  await store.writeChange('transaction', 'archive', T2, {});

  // Store level: never returned or timed.
  expect((await store.nextOps(Number.MAX_SAFE_INTEGER)).map((o) => o.entity)).toEqual(['person', 'occasion']);
  expect((await store.nextOps()).every((o) => o.entity !== 'transaction')).toBe(true);

  const engine = createSyncEngine();
  engine.start(store);
  for (let i = 0; i < 5; i++) await engine.syncUntilIdle();
  engine.stop();

  // Persons/occasions confirmed and pulled as in 004.
  expect(fakePersons.rows.get(P)).toMatchObject({ name: 'Ali' });
  expect(fakeOccasions.rows.get(O)).toMatchObject({ title: 'Wedding' });
  expect(await store.get('person', P)).toMatchObject({ sync_state: 'synced' });

  // Transactions: held, pending, 0 attempts, counted, never requested.
  const held = await db.getAllAsync<{ entity: string; state: string; attempts: number; last_error: null }>(
    'SELECT entity, state, attempts, last_error FROM outbox ORDER BY seq',
  );
  expect(held).toHaveLength(4);
  expect(held.every((o) => o.entity === 'transaction' && o.state === 'pending' && o.attempts === 0 && o.last_error === null)).toBe(true);
  expect(await store.nextAttemptAt()).toBeNull();
  expect(await store.status()).toMatchObject({ pending: 4, unsynchronized: 4, blocked: 0 });
  expect(mockTables).not.toContain('transactions');
  expect(mockTables).toEqual(expect.arrayContaining(['persons', 'occasions']));
  expect(sendSpy.mock.calls.every(([op]) => op.entity !== 'transaction')).toBe(true);
  expect(await store.get('transaction', T)).toMatchObject({ sync_state: 'pending', amount_minor: 5000 });
  db.close();
});

test('sendOp throws on a transaction op (unreachable under the hold rule)', async () => {
  await expect(
    remote.sendOp(
      {
        seq: 1,
        op_id: 'x',
        entity: 'transaction',
        entity_id: T,
        kind: 'create',
        payload: '{}',
        state: 'pending',
        attempts: 0,
        next_attempt_at: 0,
        last_error: null,
        created_at: 0,
      },
      null,
      'user-a',
    ),
  ).rejects.toThrow(/held/);
});
