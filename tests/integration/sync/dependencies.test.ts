// 006 T031 + T080: transaction ops wait on unconfirmed persons/occasions (FR-021–021d, SC-002),
// scenarios S1–S5 and E1–E4 of specs/006-transactions-sync/contracts/sync-protocol.md and
// quickstart §1, with attempt accounting (FR-021b); and changes held by 005 (FR-018h) are sent
// under the waiting rule (US5 #14). Real node:sqlite store, real engine, fake backends.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppState } from 'react-native';

import {
  type AccountStore,
  createAccountStore,
  type OutboxOp,
} from '@/services/local/accountStore';
import * as remote from '@/services/sync/remote';
import { createSyncEngine } from '@/services/sync/syncEngine';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';
import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

/** Server writes in arrival order: `<table> insert <id>` / `<table> update <columns>`. */
const mockLog: string[] = [];

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) => {
        const b = (table === 'occasions' ? occasions : persons).supabase.from(table);
        return {
          select: b.select,
          insert: (p: { id: string }) => {
            mockLog.push(`${table} insert ${p.id}`);
            return b.insert(p);
          },
          update: (p: object) => {
            mockLog.push(`${table} update ${Object.keys(p).join(',')}`);
            return b.update(p);
          },
        };
      },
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

const id = (c: string, n = 0) =>
  `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(11)}${n}`;
const P = id('a', 1);
const P2 = id('a', 2);
const P3 = id('a', 3);
const Q = id('a', 9); // unrelated person
const O = id('b', 1);
const O2 = id('b', 2);
const T = id('c', 1);
const T2 = id('c', 2);
const U = id('c', 9); // unrelated transaction

const BAD_NAME = ' bad '; // 23514 on the fake → blocked validation (keeps a person unconfirmed)
const person = (name = 'Ali') => ({ name, phone: null, relationship: null, notes: null });
const occasion = (title = 'Wedding') => ({
  title,
  type: 'wedding',
  occasion_date: null,
  notes: null,
});
const tx = (over: Record<string, unknown> = {}) => ({
  person_id: P,
  occasion_id: null,
  direction: 'RECEIVED',
  amount_minor: 1000,
  transaction_date: '2026-12-01',
  note: null,
  ...over,
});

let db: NodeSqliteDb;
let store: AccountStore;
let engine: ReturnType<typeof createSyncEngine>;

beforeAll(() => {
  Object.defineProperty(AppState, 'currentState', { get: () => 'active', configurable: true });
});

async function open(file?: string) {
  db = openNodeSqliteDb(file);
  store = await createAccountStore(db, 'user-a');
  engine = createSyncEngine();
  engine.start(store);
}

beforeEach(async () => {
  fakePersons.reset();
  fakeOccasions.reset();
  mockLog.length = 0;
  await open();
  await engine.syncUntilIdle();
  mockLog.length = 0;
});

afterEach(() => {
  engine.stop();
  db.close();
  jest.restoreAllMocks();
});

const sync = () => engine.syncUntilIdle();
const txOps = () =>
  db.getAllAsync<OutboxOp>("SELECT * FROM outbox WHERE entity = 'transaction' ORDER BY seq");
const txRequests = () => mockLog.filter((l) => l.startsWith('transactions'));

/** E1: every op handed to `markInFlight` is its record's head op at that moment. */
function assertHeadOnly() {
  const real = store.markInFlight;
  return jest.spyOn(store, 'markInFlight').mockImplementation(async (op) => {
    const [{ head }] = await db.getAllAsync<{ head: number }>(
      'SELECT min(seq) AS head FROM outbox WHERE entity_id = ?',
      [op.entity_id],
    );
    expect(op.seq).toBe(head);
    return real(op);
  });
}

/** Waiting = no write: op rows byte-equal across many passes; nothing sent for them. */
async function expectWaitingAcross(passes = 5) {
  const before = JSON.stringify(await txOps());
  for (let i = 0; i < passes; i += 1) await sync();
  expect(JSON.stringify(await txOps())).toBe(before);
  expect((await txOps()).every((o) => o.state === 'pending' && o.attempts === 0)).toBe(true);
  expect(txRequests()).toEqual([]);
}

describe('scenarios S1–S5', () => {
  test('S1: create then amount edit before P is confirmed → never sent before the create', async () => {
    assertHeadOnly();
    await store.writeChange('person', 'create', P, person(BAD_NAME));
    await store.writeChange('transaction', 'create', T, tx());
    await store.writeChange('transaction', 'update', T, { amount_minor: 2000 });
    await store.writeChange('person', 'create', Q, person('Q')); // unrelated, syncs meanwhile

    await expectWaitingAcross();
    expect(fakePersons.rows.has(Q)).toBe(true);
    expect((await store.ops(P))[0]).toMatchObject({ state: 'blocked', last_error: 'validation' });

    await store.writeChange('person', 'update', P, { name: 'Ali' }); // fixes the blocked create
    await sync();
    expect(mockLog.filter((l) => !l.includes(Q))).toEqual([
      `persons insert ${P}`,
      `persons insert ${P}`,
      `transactions insert ${T}`,
      'transactions update amount_minor,last_op_id',
    ]);
    expect(fakeTransactions.rows.get(T)).toMatchObject({ amount_minor: 2000, version: 2 });
    expect(await txOps()).toEqual([]);
  });

  test('S2: create then archive before P is confirmed → archive only after the create, version-guarded', async () => {
    await store.writeChange('person', 'create', P, person(BAD_NAME));
    await store.writeChange('transaction', 'create', T, tx());
    await store.writeChange('transaction', 'archive', T, {});
    await expectWaitingAcross();
    await store.writeChange('person', 'update', P, { name: 'Ali' });
    await sync();
    expect(txRequests()).toEqual([
      `transactions insert ${T}`,
      'transactions update archived_at,last_op_id',
    ]);
    expect(fakeTransactions.updates.at(-1)).toMatchObject({
      eq: { id: T, version: 1 },
      is: { archived_at: null },
    });
    expect(fakeTransactions.rows.get(T)?.archived_at).not.toBeNull();
  });

  test('S3: re-point to an unconfirmed person waits, a later note edit waits behind it', async () => {
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    mockLog.length = 0;

    await store.writeChange('person', 'create', P2, person(BAD_NAME));
    await store.writeChange('transaction', 'update', T, { person_id: P2 });
    await store.writeChange('transaction', 'update', T, { note: 'later' });
    await store.writeChange('transaction', 'create', U, tx({ amount_minor: 5 })); // unrelated, on P
    await sync();
    expect(txRequests()).toEqual([`transactions insert ${U}`]);
    mockLog.length = 0;
    const before = JSON.stringify((await txOps()).filter((o) => o.entity_id === T));
    for (let i = 0; i < 5; i += 1) await sync();
    expect(JSON.stringify((await txOps()).filter((o) => o.entity_id === T))).toBe(before);
    expect(txRequests()).toEqual([]);

    await store.writeChange('person', 'update', P2, { name: 'P2' });
    await sync();
    expect(txRequests()).toEqual([
      'transactions update person_id,last_op_id',
      'transactions update note,last_op_id',
    ]);
    expect(fakeTransactions.rows.get(T)).toMatchObject({ person_id: P2, note: 'later' });
  });

  test('S3: same with an unconfirmed occasion; occasion_id = null never waits', async () => {
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('occasion', 'create', O, occasion());
    await store.writeChange('transaction', 'create', T, tx({ occasion_id: O }));
    await sync();
    mockLog.length = 0;

    await store.writeChange('transaction', 'update', T, { occasion_id: null });
    await sync();
    expect(txRequests()).toEqual(['transactions update occasion_id,last_op_id']);
    mockLog.length = 0;

    await store.writeChange('occasion', 'create', O2, occasion(' x '));
    await store.writeChange('transaction', 'update', T, { occasion_id: O2 });
    await expectWaitingAcrossFor(T);
    await store.writeChange('occasion', 'update', O2, { title: 'Fixed' });
    await sync();
    expect(txRequests()).toEqual(['transactions update occasion_id,last_op_id']);
  });

  test('S3: re-point to P2 then back to P → the first op still waits on P2', async () => {
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    mockLog.length = 0;
    await store.writeChange('person', 'create', P2, person(BAD_NAME));
    await store.writeChange('transaction', 'update', T, { person_id: P2 });
    await store.writeChange('transaction', 'update', T, { person_id: P });
    expect((await store.get('transaction', T))!.person_id).toBe(P);
    await expectWaitingAcrossFor(T);
  });

  test('S4/S5: P confirmed, O not → still waiting (OR); O confirmed → ops go out in seq order', async () => {
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('occasion', 'create', O, occasion(' x '));
    await store.writeChange('transaction', 'create', T, tx({ occasion_id: O }));
    await store.writeChange('transaction', 'update', T, { note: 'n' });
    await store.writeChange('transaction', 'create', T2, tx({ amount_minor: 7 })); // only P → sendable
    await sync();
    expect(txRequests()).toEqual([`transactions insert ${T2}`]);
    mockLog.length = 0;
    await expectWaitingAcrossFor(T);

    await store.writeChange('occasion', 'update', O, { title: 'Wedding' });
    await sync();
    expect(txRequests()).toEqual([
      `transactions insert ${T}`,
      'transactions update note,last_op_id',
    ]);
    expect(await txOps()).toEqual([]);
  });
});

/** Like `expectWaitingAcross`, for one transaction's ops only. */
async function expectWaitingAcrossFor(entityId: string, passes = 5) {
  const mine = async () => (await txOps()).filter((o) => o.entity_id === entityId);
  const before = JSON.stringify(await mine());
  for (let i = 0; i < passes; i += 1) await sync();
  expect(JSON.stringify(await mine())).toBe(before);
  expect((await mine()).every((o) => o.state === 'pending' && o.attempts === 0)).toBe(true);
  expect(txRequests()).toEqual([]);
}

describe('server decides / attempt accounting', () => {
  test('reference to an id with no local row → sent; 23503 → blocked dependency_missing', async () => {
    await store.writeChange('transaction', 'create', T, tx({ person_id: P3 }));
    await sync();
    expect(txRequests()).toEqual([`transactions insert ${T}`]);
    expect((await txOps())[0]).toMatchObject({
      state: 'blocked',
      last_error: 'dependency_missing',
    });
    expect(await store.get('transaction', T)).toMatchObject({ sync_state: 'blocked' });
  });

  test('23503 with every dependency confirmed locally → blocked dependency_missing', async () => {
    // P confirmed on this device but gone from the server (e.g. another account's row).
    await store.applyPull('person', [
      {
        id: P,
        ...person(),
        archived_at: null,
        created_at: 'x',
        updated_at: 'x',
        version: 1,
        last_op_id: null,
      },
    ]);
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    expect((await txOps())[0]).toMatchObject({
      state: 'blocked',
      last_error: 'dependency_missing',
      attempts: 1,
    });
  });

  test('23503 while still waiting → markWaiting: an op with attempts = 2 is back to 2, pending', async () => {
    await store.writeChange('transaction', 'create', T, tx({ person_id: P3 })); // not waiting: no local P3
    await db.runAsync(
      "UPDATE outbox SET attempts = 2, last_error = 'server_error' WHERE entity_id = ?",
      [T],
    );
    const realSend = remote.sendOp;
    jest.spyOn(remote, 'sendOp').mockImplementationOnce(async (op, base, owner) => {
      // While in flight, P3 appears locally, unconfirmed (its create is blocked).
      await store.writeChange('person', 'create', P3, person(BAD_NAME));
      return realSend(op, base, owner);
    });
    const waiting = jest.spyOn(store, 'markWaiting');
    await sync();
    expect(waiting).toHaveBeenCalledTimes(1);
    expect((await txOps())[0]).toMatchObject({ state: 'pending', attempts: 2, last_error: null });
    expect(await store.waitingOn((await txOps())[0]!)).toBe(true);
  });
});

describe('approved-decision checks E1–E4', () => {
  test('E2: snapshot keeps P; the head op waits on P2 (not the local P3)', async () => {
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('person', 'create', P3, person('P3'));
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    mockLog.length = 0;
    await store.writeChange('person', 'create', P2, person(BAD_NAME));
    await store.writeChange('transaction', 'update', T, { person_id: P2 });
    await store.writeChange('transaction', 'update', T, { person_id: P3 });
    const rec = (await store.get('transaction', T))!;
    expect(rec.person_id).toBe(P3);
    expect(JSON.parse(rec.server_snapshot!).person_id).toBe(P);
    expect(await store.waitingOn((await txOps())[0]!)).toBe(true);
    await expectWaitingAcrossFor(T);
  });

  test('E3: amount-only head edit is sent while a later op re-points to an unconfirmed person', async () => {
    assertHeadOnly();
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    mockLog.length = 0;
    await store.writeChange('person', 'create', P3, person(BAD_NAME));
    await store.writeChange('transaction', 'update', T, { amount_minor: 3000 });
    await store.writeChange('transaction', 'update', T, { person_id: P3 });
    await sync();
    expect(txRequests()).toEqual(['transactions update amount_minor,last_op_id']);
    expect(await txOps()).toHaveLength(1);
    expect(await store.waitingOn((await txOps())[0]!)).toBe(true);
  });

  test('E4: a blocked head holds later ops until it is resolved', async () => {
    assertHeadOnly();
    await store.writeChange('person', 'create', P, person());
    await store.writeChange('transaction', 'create', T, tx());
    await sync();
    mockLog.length = 0;
    await store.writeChange('transaction', 'update', T, { note: ' padded ' }); // 23514 → blocked
    await store.writeChange('transaction', 'update', T, { amount_minor: 9 });
    await sync();
    await sync();
    expect(txRequests()).toEqual(['transactions update note,last_op_id']);
    expect((await txOps()).map((o) => o.state)).toEqual(['blocked', 'pending']);

    await store.writeChange('transaction', 'update', T, { note: 'fixed' });
    await sync();
    expect(txRequests().slice(1)).toEqual([
      'transactions update note,last_op_id',
      'transactions update amount_minor,last_op_id',
    ]);
    expect(fakeTransactions.rows.get(T)).toMatchObject({ note: 'fixed', amount_minor: 9 });
  });
});

// --- T080 (US5 #14): changes held by 005 ---------------------------------------------------------

test('held by 005: queued transaction ops are sent in seq order, each once; waiting ones after confirmation', async () => {
  engine.stop();
  db.close();
  const file = join(mkdtempSync(join(tmpdir(), 'nuqta-held-')), 'held.db');

  // The store as 005 left it: persons/occasions synced under 005, transaction ops never sent.
  db = openNodeSqliteDb(file);
  const s005 = await createAccountStore(db, 'user-a');
  fakePersons.seed({ id: P, name: 'Ali' });
  await s005.applyPull('person', [
    {
      id: P,
      ...person(),
      archived_at: null,
      created_at: 'x',
      updated_at: 'x',
      version: 1,
      last_op_id: null,
    },
  ]);
  await s005.writeChange('transaction', 'create', T, tx()); // on a confirmed person
  await s005.writeChange('person', 'create', P2, person()); // offline, unconfirmed
  await s005.writeChange('transaction', 'create', T2, tx({ person_id: P2 })); // on it
  await s005.writeChange('occasion', 'create', O, occasion(' x ')); // offline, will block
  await s005.writeChange('transaction', 'update', T, { occasion_id: O }); // waits on O
  await s005.writeChange('transaction', 'archive', T2, {});
  await s005.writeChange('person', 'create', Q, person('Q')); // interleaved
  const held = await db.getAllAsync<OutboxOp>('SELECT * FROM outbox ORDER BY seq');
  db.close();

  mockLog.length = 0;
  await open(file); // 006 code: waiting predicate in place, no hold
  await sync();
  await sync();
  expect(mockLog).toEqual([
    `transactions insert ${T}`,
    `persons insert ${P2}`,
    `transactions insert ${T2}`,
    `occasions insert ${O}`, // blocked (validation)
    'transactions update archived_at,last_op_id',
    `persons insert ${Q}`,
  ]);
  // T's re-point waits on O: unchanged (same seq, op_id, attempts 0).
  const waiting = await txOps();
  expect(waiting.map((o) => [o.seq, o.op_id, o.state, o.attempts])).toEqual(
    held
      .filter((o) => o.entity_id === T && o.kind === 'update')
      .map((o) => [o.seq, o.op_id, 'pending', 0]),
  );

  await store.writeChange('occasion', 'update', O, { title: 'Wedding' });
  mockLog.length = 0;
  await sync();
  expect(mockLog).toEqual([`occasions insert ${O}`, 'transactions update occasion_id,last_op_id']);
  expect(await db.getAllAsync('SELECT * FROM outbox')).toEqual([]);
  expect(fakeTransactions.rows.size).toBe(2);
  expect(fakeTransactions.rows.get(T)).toMatchObject({ occasion_id: O, version: 2 });
  expect(fakeTransactions.rows.get(T2)?.archived_at).not.toBeNull();
});
