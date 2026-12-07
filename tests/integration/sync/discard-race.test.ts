// 006 T053 (F10, FR-022b/d): cascade discard vs the engine's send, on two real node:sqlite
// connections to one WAL file (A = engine side, B = Needs Attention side). Orderings (a)–(d) of
// specs/006-transactions-sync/quickstart.md §1 "Discard vs send race".
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import {
  type AccountStore,
  createAccountStore,
  DiscardChangedError,
  type DiscardPlan,
} from '@/services/local/accountStore';
import type { Db } from '@/services/local/db';
import * as remote from '@/services/sync/remote';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => (table === 'occasions' ? occasions : persons).supabase.from(table),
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
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const Q = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9';
const T = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const stamp = { archived_at: null, created_at: 'x', updated_at: 'x', version: 1, last_op_id: null };
const person = (name: string) => ({ name, phone: null, relationship: null, notes: null });

let dbA: NodeSqliteDb;
let dbB: NodeSqliteDb;
let A: AccountStore;
let B: AccountStore;
/** Runs inside B's exclusive transaction, after its work and before COMMIT. */
let beforeCommitB: (() => Promise<void>) | null = null;

function hooked(inner: NodeSqliteDb): Db {
  return {
    ...inner,
    withExclusiveTransactionAsync: (fn) =>
      inner.withExclusiveTransactionAsync(async (tx) => {
        await fn(tx);
        await beforeCommitB?.();
      }),
  };
}

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

beforeEach(async () => {
  fakePersons.reset();
  beforeCommitB = null;
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-race-')), 'race.db');
  dbA = openNodeSqliteDb(file);
  await dbA.execAsync('PRAGMA journal_mode = WAL');
  A = await createAccountStore(dbA, 'user-a');
  dbB = openNodeSqliteDb(file);
  B = await createAccountStore(hooked(dbB), 'user-a');

  // P confirmed (server + device); X never confirmed, its create blocked; Q unrelated.
  fakePersons.seed({ id: P, name: 'P' });
  await A.applyPull('person', [{ id: P, ...person('P'), ...stamp }]);
  await A.writeChange('person', 'create', X, person('X'));
  const [xHead] = await A.ops(X);
  await A.markInFlight(xHead!);
  await A.markBlocked(xHead!, 'validation');
  // Dependent T: create on confirmed P (sendable), then a queued edit re-pointing to X.
  await A.writeChange('transaction', 'create', T, {
    person_id: P,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 100,
    transaction_date: '2026-12-01',
    note: null,
  });
  await A.writeChange('transaction', 'update', T, { person_id: X });
  await A.writeChange('person', 'create', Q, person(' bad ')); // unrelated; blocked when sent
});

afterEach(() => {
  dbA.close();
  dbB.close();
  jest.restoreAllMocks();
});

const snapshot = async () => ({
  persons: await dbA.getAllAsync('SELECT * FROM persons ORDER BY id'),
  transactions: await dbA.getAllAsync('SELECT * FROM transactions ORDER BY id'),
  outbox: await dbA.getAllAsync('SELECT * FROM outbox ORDER BY seq'),
  seq: await dbA.getAllAsync('SELECT * FROM sqlite_sequence ORDER BY name'),
  log: await dbA.getAllAsync('SELECT count(*) AS n FROM sync_log'),
});
const tCreate = async () => (await A.nextOps()).find((o) => o.entity_id === T)!;
const cascade: DiscardPlan = { kind: 'cascade', ids: [T], n: 1 };

test('setup: plan is cascade and T create is sendable', async () => {
  expect(await B.discardPlan(X)).toEqual(cascade);
  expect(await tCreate()).toMatchObject({ kind: 'create' });
});

test('(a) discard commits before markInFlight → false; the engine holding the op sends 0 requests', async () => {
  const send = jest.spyOn(remote, 'sendOp');
  const realNext = A.nextOps;
  jest.spyOn(A, 'nextOps').mockImplementationOnce(async (now) => {
    const ops = await realNext(now); // the engine now holds T's create
    await B.discard(X, cascade); // committed on connection B
    return ops;
  });
  const markInFlight = jest.spyOn(A, 'markInFlight');
  const engine = createSyncEngine();
  engine.start(A);
  await engine.syncUntilIdle();
  engine.stop();

  expect(send.mock.calls.filter(([op]) => op.entity_id === T)).toEqual([]);
  const tCall =
    markInFlight.mock.results[markInFlight.mock.calls.findIndex(([op]) => op.entity_id === T)];
  expect(await tCall?.value).toBe(false);
  expect(fakeTransactions.rows.size).toBe(0);
  expect(await A.get('transaction', T)).toBeNull();
  expect(await A.get('person', X)).toBeNull();
  expect(await A.get('person', Q)).not.toBeNull(); // unrelated kept
});

test('(b) markInFlight commits first → discard throws DiscardChangedError, everything unchanged', async () => {
  expect(await A.markInFlight(await tCreate())).toBe(true);
  const before = await snapshot();
  await expect(B.discard(X, cascade)).rejects.toBeInstanceOf(DiscardChangedError);
  expect(await snapshot()).toEqual(before);
});

test('(c) discard holds the write lock while markInFlight runs → busy; then 0 rows, 0 requests', async () => {
  const op = await tCreate();
  let during: unknown = null;
  beforeCommitB = async () => {
    beforeCommitB = null;
    during = await A.markInFlight(op).then(
      () => 'no error',
      (e: unknown) => e,
    );
  };
  await B.discard(X, cascade);
  expect(String(during)).toMatch(/locked|busy/i);
  expect(await A.markInFlight(op)).toBe(false);
  expect(await dbA.getAllAsync('SELECT * FROM outbox WHERE entity_id IN (?, ?)', [X, T])).toEqual(
    [],
  );
  expect(fakeTransactions.rows.size).toBe(0);
});

test('(d) dialog open, then T goes in flight → DiscardChangedError, byte-equal; after T confirms → refused', async () => {
  expect(await B.discardPlan(X)).toEqual(cascade); // dialog shown
  const op = await tCreate();
  expect(await A.markInFlight(op)).toBe(true); // committed on A
  const before = await snapshot();
  await expect(B.discard(X, cascade)).rejects.toBeInstanceOf(DiscardChangedError);
  expect(await snapshot()).toEqual(before);

  const result = await remote.sendOp(op, null, 'user-a'); // T's send proceeds
  if (result.outcome !== 'confirmed') throw new Error(result.outcome);
  await A.confirm(op, result.row);
  expect(await B.discardPlan(X)).toEqual({ kind: 'refused', n: 1 });
});
