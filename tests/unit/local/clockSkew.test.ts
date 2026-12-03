// Batch 4: a backward device-clock jump must not park queued changes. A retry is never scheduled
// further ahead than the longest backoff, so anything beyond that is due now.
import { createAccountStore } from '@/services/local/accountStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const HOURS_2 = 2 * 60 * 60 * 1000;

test('clock moved back 2 h after a retry was scheduled → op still due, timer not parked', async () => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  await store.writeChange('person', 'create', P, person);
  const [op] = await store.nextOps();
  await store.markRetry(op!, 'network', 5_000);
  const now = Date.now();

  expect(await store.nextOps(now)).toEqual([]); // ordinary backoff still honoured
  expect(await store.nextAttemptAt(now)).toBeGreaterThan(now);

  const skewed = now - HOURS_2;
  expect((await store.nextOps(skewed)).map((o) => o.op_id)).toEqual([op!.op_id]);
  expect(await store.nextAttemptAt(skewed)).toBe(skewed);
  db.close();
});
