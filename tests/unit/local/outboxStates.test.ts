// 006 T026: conditional outbox transitions (markInFlight / markWaiting) and the waiting predicate
// (waitingOn, nextOps, nextAttemptAt). Contract: specs/006-transactions-sync/contracts/
// sync-protocol.md §Local store API, §Effective references, §Attempt accounting.
import {
  type AccountStore,
  createAccountStore,
  type OutboxOp,
} from '@/services/local/accountStore';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const O2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const FAR = Number.MAX_SAFE_INTEGER;

const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const occasion = { title: 'Wedding', type: 'wedding', occasion_date: null, notes: null };
const tx = (over: Record<string, unknown> = {}) => ({
  person_id: P,
  occasion_id: null,
  direction: 'RECEIVED',
  amount_minor: 1000,
  transaction_date: '2026-12-01',
  note: null,
  ...over,
});
const stamp = {
  archived_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  version: 1,
  last_op_id: null,
};

let db: NodeSqliteDb;
let store: AccountStore;

beforeEach(async () => {
  db = openNodeSqliteDb();
  store = await createAccountStore(db, USER);
});
afterEach(() => db.close());

const row = async (seq: number) =>
  (await db.getAllAsync<OutboxOp>('SELECT * FROM outbox WHERE seq = ?', [seq]))[0];
const allOps = () => db.getAllAsync<OutboxOp>('SELECT * FROM outbox ORDER BY seq');
const confirmedPerson = (id: string) => store.applyPull('person', [{ id, ...person, ...stamp }]);
const confirmedOccasion = (id: string) =>
  store.applyPull('occasion', [{ id, ...occasion, ...stamp }]);
const confirmedTx = (over: Record<string, unknown> = {}) =>
  store.applyPull('transaction', [{ id: T, ...tx(over), ...stamp }]);

describe('markInFlight', () => {
  test('pending → in_flight, attempts + 1, returns true', async () => {
    await store.writeChange('person', 'create', P, person);
    const [op] = await allOps();
    expect(await store.markInFlight(op!)).toBe(true);
    expect(await row(op!.seq)).toMatchObject({ state: 'in_flight', attempts: 1 });
  });

  test.each(['person', 'occasion', 'transaction'] as const)(
    '%s op in_flight, blocked or deleted → false, row unchanged',
    async (entity) => {
      const values = entity === 'person' ? person : entity === 'occasion' ? occasion : tx();
      await store.writeChange(entity, 'create', T, values);
      const [op] = await allOps();

      await store.markInFlight(op!);
      const inFlight = await row(op!.seq);
      expect(await store.markInFlight(op!)).toBe(false);
      expect(await row(op!.seq)).toEqual(inFlight);

      await store.markBlocked(op!, 'validation');
      const blocked = await row(op!.seq);
      expect(await store.markInFlight(op!)).toBe(false);
      expect(await row(op!.seq)).toEqual(blocked);

      await db.runAsync('DELETE FROM outbox WHERE seq = ?', [op!.seq]);
      expect(await store.markInFlight(op!)).toBe(false);
      expect(await allOps()).toEqual([]);
    },
  );
});

describe('markWaiting', () => {
  test('in_flight → pending, attempts − 1, last_error null, next_attempt_at unchanged', async () => {
    await store.writeChange('person', 'create', P, person);
    const [op] = await allOps();
    await store.markRetry(op!, 'network', 5000); // an earlier genuine failure
    await store.markInFlight(op!);
    await store.markInFlight({ ...op!, state: 'pending' }); // no-op (already in flight)
    const before = await row(op!.seq);
    expect(before).toMatchObject({ state: 'in_flight', attempts: 1 });
    await db.runAsync("UPDATE outbox SET state = 'pending' WHERE seq = ?", [op!.seq]);
    await store.markInFlight(op!); // second real send
    const sent = await row(op!.seq);
    expect(sent.attempts).toBe(2);

    expect(await store.markWaiting(op!)).toBe(true);
    expect(await row(op!.seq)).toMatchObject({
      state: 'pending',
      attempts: 1,
      last_error: null,
      next_attempt_at: sent.next_attempt_at,
    });
  });

  test('second call, or on a pending op → 0 rows, attempts unchanged, never negative', async () => {
    await store.writeChange('person', 'create', P, person);
    const [op] = await allOps();
    expect(await store.markWaiting(op!)).toBe(false);
    expect((await row(op!.seq)).attempts).toBe(0);
    await store.markInFlight(op!);
    expect(await store.markWaiting(op!)).toBe(true);
    expect(await store.markWaiting(op!)).toBe(false);
    expect((await row(op!.seq)).attempts).toBe(0);
  });
});

describe('waiting predicate (effective references)', () => {
  const sendable = async () => (await store.nextOps(FAR)).map((o) => o.entity_id);

  test('create on an unconfirmed person waits; on a confirmed person does not', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('transaction', 'create', T, tx());
    const tOp = (await allOps())[1]!;
    expect(await store.waitingOn(tOp)).toBe(true);
    expect(await sendable()).toEqual([P]);

    await store.confirm((await allOps())[0]!, { id: P, ...person, ...stamp });
    expect(await store.waitingOn(tOp)).toBe(false);
    expect(await sendable()).toEqual([T]);
  });

  test('unconfirmed occasion waits (OR); occasion_id null never waits on an occasion', async () => {
    await confirmedPerson(P);
    await store.writeChange('occasion', 'create', O, occasion);
    await store.writeChange('transaction', 'create', T, tx({ occasion_id: O }));
    expect(await store.waitingOn((await allOps())[1]!)).toBe(true);

    await store.discard(O);
    await store.discard(T);
    await store.writeChange('transaction', 'create', T, tx({ occasion_id: null }));
    expect(await store.waitingOn((await allOps())[0]!)).toBe(false);
  });

  test('a reference with no local row is not waiting (the server decides)', async () => {
    await store.writeChange('transaction', 'create', T, tx({ person_id: P2, occasion_id: O2 }));
    expect(await store.waitingOn((await allOps())[0]!)).toBe(false);
  });

  test('edit: payload key wins; snapshot used for keys it does not carry', async () => {
    await confirmedPerson(P);
    await confirmedOccasion(O);
    await confirmedTx({ occasion_id: O });
    await store.writeChange('person', 'create', P2, person);

    // amount-only edit: refs from the snapshot (both confirmed) → not waiting
    await store.writeChange('transaction', 'update', T, { amount_minor: 2000 });
    const [amountEdit] = (await allOps()).filter((o) => o.entity === 'transaction');
    expect(await store.waitingOn(amountEdit!)).toBe(false);

    // re-point to the unconfirmed P2 in a later op: the earlier head op is still sendable
    await store.writeChange('transaction', 'update', T, { person_id: P2 });
    expect(await store.waitingOn(amountEdit!)).toBe(false);
    expect(await sendable()).toEqual(expect.arrayContaining([T]));

    // once the amount edit is confirmed, the re-point is the head and waits on P2
    await store.confirm(amountEdit!, {
      id: T,
      ...tx({ occasion_id: O, amount_minor: 2000 }),
      ...stamp,
      version: 2,
    });
    const [repoint] = (await allOps()).filter((o) => o.entity === 'transaction');
    expect(await store.waitingOn(repoint!)).toBe(true);
    expect(await sendable()).not.toContain(T);
  });

  test('archive payload has no keys → snapshot refs', async () => {
    await confirmedPerson(P);
    await confirmedTx();
    await store.writeChange('transaction', 'archive', T, {});
    expect(await store.waitingOn((await allOps())[0]!)).toBe(false);
  });

  test('no snapshot on a non-create head → current local value (fallback)', async () => {
    await store.writeChange('person', 'create', P2, person);
    await confirmedTx();
    await db.runAsync(
      'UPDATE transactions SET server_snapshot = NULL, person_id = ? WHERE id = ?',
      [P2, T],
    );
    await db.runAsync(
      `INSERT INTO outbox (op_id, entity, entity_id, kind, payload, state, next_attempt_at, created_at)
       VALUES ('x', 'transaction', ?, 'update', '{"note":"n"}', 'pending', 0, 0)`,
      [T],
    );
    const op = (await allOps()).find((o) => o.entity === 'transaction')!;
    expect(await store.waitingOn(op)).toBe(true);
  });

  test('a waiting op never arms the timer; persons/occasions ops do', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('transaction', 'create', T, tx());
    await db.runAsync("UPDATE outbox SET next_attempt_at = 500 WHERE entity = 'transaction'");
    await db.runAsync("UPDATE outbox SET state = 'blocked' WHERE entity = 'person'");
    expect(await store.nextAttemptAt(1000)).toBeNull();
    await db.runAsync(
      "UPDATE outbox SET state = 'pending', next_attempt_at = 700 WHERE entity = 'person'",
    );
    expect(await store.nextAttemptAt(1000)).toBe(700);
  });

  test('persons and occasions ops never wait', async () => {
    await store.writeChange('person', 'create', P, person);
    expect(await store.waitingOn((await allOps())[0]!)).toBe(false);
  });
});
