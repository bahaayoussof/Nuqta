// T032 (US2, testing-plan A3, Clarification Q5) + T034: sync starts without user action while the
// app is in the foreground — retry timer 5 s then 10 s while the network is down, AppState
// `active` triggers a run, background cancels the timer (no request while backgrounded), a closed
// gate without a pause probes every 10 s, and an online open pulls.
import { AppState } from 'react-native';

import { type AccountStore, createAccountStore } from '@/services/local/accountStore';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

let mockSessionUser: string | null = 'user-a';
let mockDown = false;

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        const fake = table === 'persons' ? persons : occasions;
        if (mockDown) fake.failNext('network');
        return fake.supabase.from(table);
      },
      auth: {
        getSession: async () => ({
          data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null },
          error: null,
        }),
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

let appState = 'active';
let onAppState: ((state: string) => void) | null = null;
let db: NodeSqliteDb;
let store: AccountStore;
let engine: ReturnType<typeof createSyncEngine>;

/** Lets the engine's promise chains (node:sqlite + fakes, no real I/O) settle. */
const settle = async () => {
  for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setImmediate(resolve));
};
const advance = async (ms: number) => {
  await jest.advanceTimersByTimeAsync(ms);
  await settle();
};
const createOutcomes = async () =>
  (
    await db.getAllAsync<{ outcome: string }>(
      "SELECT outcome FROM sync_log WHERE kind = 'create' ORDER BY id",
    )
  ).map((r) => r.outcome);

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => appState, configurable: true });
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, fn: never) => {
    onAppState = fn;
    return { remove: () => (onAppState = null) };
  }) as never);
});

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  fakePersons.reset();
  mockSessionUser = 'user-a';
  mockDown = false;
  appState = 'active';
  db = openNodeSqliteDb();
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
});

afterEach(() => {
  engine.stop();
  jest.useRealTimers();
  db.close();
});

test('network down: retries after 5 s, then 10 s; network back → drains on the next probe', async () => {
  await store.writeChange('person', 'create', P, person);
  mockDown = true;
  engine.start(store);
  await settle();
  expect(await createOutcomes()).toEqual(['network']);

  await advance(4_999);
  expect(await createOutcomes()).toEqual(['network']);
  await advance(1);
  expect(await createOutcomes()).toEqual(['network', 'network']);

  mockDown = false;
  await advance(9_999);
  expect(fakePersons.rows.size).toBe(0);
  await advance(1);
  expect(await createOutcomes()).toEqual(['network', 'network', 'confirmed']);
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
});

test('background cancels the timer: no request while backgrounded; `active` drains', async () => {
  await store.writeChange('person', 'create', P, person);
  mockDown = true;
  engine.start(store);
  await settle();

  appState = 'background';
  onAppState?.('background');
  mockDown = false;
  await advance(10 * 60_000);
  expect(await createOutcomes()).toEqual(['network']); // nothing sent in the background
  expect(fakePersons.rows.size).toBe(0);

  appState = 'active';
  onAppState?.('active');
  await settle();
  expect(await createOutcomes()).toEqual(['network', 'confirmed']);
});

test('a local save triggers a run (no user action)', async () => {
  engine.start(store);
  await settle();
  await store.writeChange('person', 'create', P, person);
  engine.trigger(); // what the hooks call after each successful save
  await settle();
  expect(fakePersons.rows.has(P)).toBe(true);
});

test('no usable session yet (not paused) → probe every 10 s; session back → drains', async () => {
  await store.writeChange('person', 'create', P, person);
  mockSessionUser = null; // e.g. expired token that could not refresh offline
  engine.start(store);
  await settle();
  await advance(10_000);
  expect(fakePersons.rows.size).toBe(0);

  mockSessionUser = 'user-a';
  await advance(10_000);
  expect(fakePersons.rows.has(P)).toBe(true);
});

test('offline with several untried records → one attempt per backoff, never a spin', async () => {
  for (const id of [P, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc']) {
    await store.writeChange('person', 'create', id, person);
  }
  mockDown = true;
  engine.start(store);
  await settle();
  expect(await createOutcomes()).toEqual(['network']);
  await advance(4_999);
  expect(await createOutcomes()).toEqual(['network']); // the other two waited too
  await advance(1);
  expect(await createOutcomes()).toEqual(['network', 'network']);
});

test('a blocked head with an op queued behind it arms no 0 ms timer (no pull loop)', async () => {
  await store.writeChange('person', 'create', P, person);
  await store.writeChange('person', 'update', P, { ...person, notes: 'later' });
  const [head] = await store.nextOps();
  await store.markBlocked(head!, 'conflict');
  engine.start(store);
  await settle();
  await advance(60_000);
  const pulls = await db.getAllAsync("SELECT id FROM sync_log WHERE kind = 'pull'");
  expect(pulls.length).toBeLessThanOrEqual(1); // the opening pull only
  expect(jest.getTimerCount()).toBe(0);
});

test('a run that fails (e.g. "database is locked") still re-arms the timer → drains on the next probe', async () => {
  await store.writeChange('person', 'create', P, person);
  const nextOps = jest.spyOn(store, 'nextOps').mockRejectedValueOnce(new Error('database is locked'));
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  engine.start(store);
  await settle();
  expect(fakePersons.rows.size).toBe(0);
  expect(jest.getTimerCount()).toBe(1); // never left without a timer while foreground

  await advance(10_000);
  expect(fakePersons.rows.has(P)).toBe(true);
  nextOps.mockRestore();
  warn.mockRestore();
});

test('paused (auth_required) → no timer at all, nothing sent however long the app stays open', async () => {
  await store.writeChange('person', 'create', P, person);
  await store.pauseSync('auth_required');
  engine.start(store);
  await advance(10 * 60_000);
  expect(fakePersons.supabase.from).not.toHaveBeenCalled();
  expect(jest.getTimerCount()).toBe(0);
});

test('T034: online app open with nothing queued → pull refreshes local records', async () => {
  const seeded = fakePersons.seed({ name: 'From another session' });
  engine.start(store);
  await settle();
  expect(await store.get('person', seeded.id)).toMatchObject({
    name: 'From another session',
    sync_state: 'synced',
  });
});
