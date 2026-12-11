// The sync indicator re-reads the status when a store write may have changed it, instead of polling
// every 3 s. Every write that changes the outbox or the pause tells the account's listeners once it
// settles; reads never do (a status read that notified would loop).
import {
  type AccountStore,
  createAccountStore,
  onStoreStatusChange,
} from '@/services/local/accountStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const USER = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const PERSON = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';

let store: AccountStore;

beforeEach(async () => {
  store = await createAccountStore(openNodeSqliteDb(), USER);
});

test('a local edit and a pause each notify the account once they are written', async () => {
  const seen: number[] = [];
  const off = onStoreStatusChange(USER, () => seen.push(1));

  await store.writeChange('person', 'create', PERSON, { name: 'Huda' });
  expect(seen).toHaveLength(1);
  expect((await store.status()).pending).toBe(1); // written before the listener ran

  await store.pauseSync('auth_required');
  expect(seen).toHaveLength(2);
  off();
});

test('reads never notify, other accounts are not told, and unsubscribing stops it', async () => {
  const mine = jest.fn();
  const other = jest.fn();
  const off = onStoreStatusChange(USER, mine);
  const offOther = onStoreStatusChange(OTHER, other);

  await store.status();
  await store.list('person');
  await store.nextOps();
  expect(mine).not.toHaveBeenCalled();

  await store.writeChange('person', 'create', PERSON, { name: 'Huda' });
  expect(mine).toHaveBeenCalledTimes(1);
  expect(other).not.toHaveBeenCalled();

  off();
  await store.pauseSync('auth_required');
  expect(mine).toHaveBeenCalledTimes(1);
  offOther();
});

test('a failed write still notifies and still fails', async () => {
  const listener = jest.fn();
  const off = onStoreStatusChange(USER, listener);
  await expect(store.resumeSync()).resolves.toBeUndefined();
  await store.markAccountDeleted();
  listener.mockClear();

  await expect(store.resumeSync()).rejects.toThrow('does not resume on sign-in');
  expect(listener).toHaveBeenCalledTimes(1);
  off();
});
