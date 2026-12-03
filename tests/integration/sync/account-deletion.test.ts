// T062 (client side of testing-plan A12): deletion pause, status outcomes, and the rule that the
// status check never carries a user session. The §B5 server (T060/T061) is not deployed: `status`
// here is the contract's answer, and the real old function's 401 is covered as `unknown`.
import { deletionStatus } from '@/services/auth/authRepository';
import {
  type AccountStore,
  createAccountStore,
  reconcilePendingDeletions,
  setCurrentStore,
} from '@/services/local/accountStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: { user: { id: 'user-a' } } }, error: null }),
    },
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));

const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REQUEST = { requestId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', secret: 'c'.repeat(64) };
const person = { name: 'X', phone: null, relationship: null, notes: null };

let db: NodeSqliteDb;
let store: AccountStore;

beforeEach(async () => {
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  setCurrentStore(store);
  await store.writeChange('person', 'create', X, person);
  await store.beginAccountDeletion(REQUEST);
});

afterEach(() => {
  setCurrentStore(null);
  db.close();
});

test('begin: durable pause and request; local use continues', async () => {
  expect((await store.status()).paused).toBe('deletion_pending');
  expect(await store.deletionRequest()).toEqual(REQUEST);
  await store.writeChange('person', 'update', X, { name: 'X2' });
  expect(await store.get('person', X)).toMatchObject({ name: 'X2' });
});

test.each([
  ['unknown', 'unknown'],
  [null, 'offline'],
] as const)('status %s proves nothing: still pending, ops and data intact', async (answer, outcome) => {
  const before = await store.ops(X);
  expect(await reconcilePendingDeletions(async () => answer)).toEqual([
    { userId: 'user-a', outcome },
  ]);
  expect((await store.status()).paused).toBe('deletion_pending');
  expect(await store.ops(X)).toEqual(before);
  expect(await store.deletionRequest()).toEqual(REQUEST);
});

test('completed: account_deleted, nothing removed, queue kept', async () => {
  await reconcilePendingDeletions(async () => 'completed');
  expect((await store.status()).paused).toBe('account_deleted');
  expect(await store.get('person', X)).toMatchObject({ name: 'X' });
  expect((await store.ops(X)).length).toBe(1);
});

test('not_completed: fields cleared, pause lifted, queue kept for sync', async () => {
  await reconcilePendingDeletions(async () => 'not_completed');
  expect((await store.status()).paused).toBeNull();
  expect(await store.deletionRequest()).toBeNull();
  expect((await store.ops(X)).length).toBe(1);
});

test('no request on this device (RB-1b): never asked, stays as it is', async () => {
  await store.resolveDeletionFailed(false);
  await store.pauseSync('deletion_pending');
  const check = jest.fn();
  expect(await reconcilePendingDeletions(check)).toEqual([]);
  expect(check).not.toHaveBeenCalled();
  expect((await store.status()).paused).toBe('deletion_pending');
});

test('begin never lowers a confirmed deletion', async () => {
  await store.markAccountDeleted();
  await store.beginAccountDeletion(REQUEST);
  expect((await store.status()).paused).toBe('account_deleted');
});

test('account_deleted is permanent: a late not_completed answer cannot resume it', async () => {
  await store.markAccountDeleted();
  await store.resolveDeletionFailed(false);
  expect((await store.status()).paused).toBe('account_deleted');
});

describe('deletionStatus: anon key only', () => {
  const realFetch = global.fetch;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://dev.example';
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
  });

  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  });

  const answer = (status: number, body: unknown = {}) => {
    const fetchMock = jest.fn(async () => new Response(JSON.stringify(body), { status }));
    global.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };

  test('sends the anon key, never a session, and only the status operation', async () => {
    const fetchMock = answer(200, { status: 'completed' });
    await expect(deletionStatus('r', 's')).resolves.toBe('completed');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://dev.example/functions/v1/delete-account');
    expect(init.headers).toMatchObject({ apikey: 'anon-key', Authorization: 'Bearer anon-key' });
    expect(JSON.parse(init.body as string)).toEqual({
      op: 'status',
      request_id: 'r',
      secret: 's',
    });
  });

  test('the deployed function without §B5 answers 401 → unknown', async () => {
    answer(401, { error: 'unauthorized' });
    await expect(deletionStatus('r', 's')).resolves.toBe('unknown');
  });

  test('no connection → null; an unexpected body → unknown', async () => {
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(deletionStatus('r', 's')).resolves.toBeNull();
    answer(200, { status: 'deleted-maybe' });
    await expect(deletionStatus('r', 's')).resolves.toBe('unknown');
  });
});
