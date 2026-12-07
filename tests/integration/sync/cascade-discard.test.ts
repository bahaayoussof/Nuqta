// 006 T052 (SC-010(b), FR-022–022f, U7): cascade discard of a never-confirmed person/occasion.
// Contract: specs/006-transactions-sync/data-model.md §5, sync-protocol.md §Discard vs send.
import {
  type AccountStore,
  createAccountStore,
  DiscardChangedError,
  type Entity,
} from '@/services/local/accountStore';
import type { Db } from '@/services/local/db';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const X = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; // the record to discard
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'; // confirmed person
const O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'; // confirmed occasion
const Q = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9'; // unrelated, unconfirmed person
const T1 = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const T2 = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
const T3 = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3';
const TU = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc9'; // unrelated transaction

const stamp = { archived_at: null, created_at: 'x', updated_at: 'x', version: 1, last_op_id: null };
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const occasion = { title: 'Wedding', type: 'wedding', occasion_date: null, notes: null };
const tx = (over: Record<string, unknown>) => ({
  person_id: P,
  occasion_id: null,
  direction: 'RECEIVED',
  amount_minor: 100,
  transaction_date: '2026-12-01',
  note: null,
  ...over,
});

let db: NodeSqliteDb;
let store: AccountStore;
let failDeletes = false;

/** A `Db` whose transactions can be made to fail on the first record delete (FR-022d). */
function failingDb(inner: NodeSqliteDb): Db {
  return {
    ...inner,
    withExclusiveTransactionAsync: (fn) =>
      inner.withExclusiveTransactionAsync((tx) =>
        fn({
          ...tx,
          runAsync: (sql, params) => {
            if (failDeletes && /^DELETE FROM (persons|occasions|transactions)/.test(sql.trim())) {
              throw new Error('injected');
            }
            return tx.runAsync(sql, params);
          },
        }),
      ),
  };
}

const dump = async () => ({
  persons: await db.getAllAsync('SELECT * FROM persons ORDER BY id'),
  occasions: await db.getAllAsync('SELECT * FROM occasions ORDER BY id'),
  transactions: await db.getAllAsync('SELECT * FROM transactions ORDER BY id'),
  outbox: await db.getAllAsync('SELECT * FROM outbox ORDER BY seq'),
  seq: await db.getAllAsync("SELECT * FROM sqlite_sequence WHERE name = 'outbox'"),
});
const logRows = () =>
  db.getAllAsync<Record<string, unknown>>("SELECT * FROM sync_log WHERE outcome = 'discarded'");

async function blockHead(id: string) {
  const [head] = await store.ops(id);
  await store.markInFlight(head!);
  await store.markBlocked(head!, 'validation');
}

beforeEach(async () => {
  failDeletes = false;
  db = openNodeSqliteDb();
  store = await createAccountStore(failingDb(db), 'user-a');
  await store.applyPull('person', [{ id: P, ...person, ...stamp }]);
  await store.applyPull('occasion', [{ id: O, ...occasion, ...stamp }]);
});
afterEach(() => db.close());

describe.each([
  ['person', 'person_id'],
  ['occasion', 'occasion_id'],
] as const)('X is a never-confirmed %s', (entity: Entity, ref) => {
  const values = entity === 'person' ? person : occasion;
  const createX = async () => {
    await store.writeChange(entity, 'create', X, values);
    await blockHead(X);
  };

  test('no dependents → simple; discard removes X, logs one row', async () => {
    await createX();
    expect(await store.discardPlan(X)).toEqual({ kind: 'simple' });
    await store.discard(X, { kind: 'simple' });
    expect(await store.get(entity, X)).toBeNull();
    expect(await logRows()).toHaveLength(1);
  });

  test('confirmed X, or X whose head is not blocked → n/a', async () => {
    await store.writeChange(entity, 'create', X, values);
    expect(await store.discardPlan(X)).toEqual({ kind: 'n/a' });
    expect(await store.discardPlan(P)).toEqual({ kind: 'n/a' });
    expect(await store.discardPlan(T1)).toEqual({ kind: 'n/a' });
  });

  test('all dependents never confirmed (incl. archived, and via a queued edit only) → cascade', async () => {
    await createX();
    await store.writeChange('transaction', 'create', T1, tx({ [ref]: X }));
    await store.writeChange('transaction', 'create', T2, tx({ [ref]: X }));
    await store.writeChange('transaction', 'archive', T2, {});
    await store.writeChange('transaction', 'create', T3, tx({})); // references X only through an edit
    await store.writeChange('transaction', 'update', T3, { [ref]: X });
    await store.writeChange('transaction', 'update', T3, { [ref]: entity === 'person' ? P : null });
    await store.writeChange('person', 'create', Q, person); // unrelated
    await store.writeChange('transaction', 'create', TU, tx({ person_id: Q })); // unrelated

    const plan = await store.discardPlan(X);
    expect(plan).toEqual({ kind: 'cascade', ids: [T1, T2, T3], n: 3 });
    const before = await dump();
    await store.discard(X, plan);

    const after = await dump();
    expect(await store.get(entity, X)).toBeNull();
    for (const t of [T1, T2, T3]) expect(await store.get('transaction', t)).toBeNull();
    // Unrelated records/ops and the other reference untouched; remaining seq values unchanged.
    expect(after.persons).toEqual(before.persons.filter((r) => (r as { id: string }).id !== X));
    expect(after.occasions).toEqual(before.occasions.filter((r) => (r as { id: string }).id !== X));
    expect(after.transactions.map((r) => (r as { id: string }).id)).toEqual([TU]);
    const kept = (before.outbox as { entity_id: string }[]).filter((o) =>
      [Q, TU].includes(o.entity_id),
    );
    expect(after.outbox).toEqual(kept);
    expect(after.seq).toEqual(before.seq);

    // U7: one row per removed record, ids/entity/kind only.
    const logs = await logRows();
    expect(logs).toHaveLength(4);
    expect(logs.map((l) => l.entity).sort()).toEqual(
      [entity, 'transaction', 'transaction', 'transaction'].sort(),
    );
    for (const l of logs) {
      expect(Object.keys(l).sort()).toEqual(
        ['at', 'entity', 'http_status', 'id', 'kind', 'op_id', 'outcome'].sort(),
      );
      expect(l).toMatchObject({ kind: 'create', http_status: null });
      expect(typeof l.op_id).toBe('string');
    }
  });

  test('a confirmed dependent → refused (n = confirmed), nothing changes', async () => {
    await createX();
    await store.writeChange('transaction', 'create', T1, tx({ [ref]: X }));
    await store.applyPull('transaction', [{ id: T2, ...tx({}), ...stamp }]);
    await store.writeChange('transaction', 'update', T2, { [ref]: X }); // confirmed, re-pointed to X
    expect(await store.discardPlan(X)).toEqual({ kind: 'refused', n: 1 });
    const before = await dump();
    await expect(store.discard(X, { kind: 'cascade', ids: [T1, T2], n: 2 })).rejects.toBeInstanceOf(
      DiscardChangedError,
    );
    expect(await dump()).toEqual(before);
    expect(await logRows()).toEqual([]);
  });

  test('eligibility changed before confirm → DiscardChangedError, nothing changed', async () => {
    await createX();
    await store.writeChange('transaction', 'create', T1, tx({ [ref]: X }));
    const plan = await store.discardPlan(X);
    await store.writeChange('transaction', 'create', T2, tx({ [ref]: X })); // new dependent meanwhile
    const before = await dump();
    await expect(store.discard(X, plan)).rejects.toBeInstanceOf(DiscardChangedError);
    expect(await dump()).toEqual(before);
    expect(await logRows()).toEqual([]);
  });

  test('injected failure mid-operation → every record and op unchanged, no log row', async () => {
    await createX();
    await store.writeChange('transaction', 'create', T1, tx({ [ref]: X }));
    const plan = await store.discardPlan(X);
    const before = await dump();
    failDeletes = true;
    await expect(store.discard(X, plan)).rejects.toThrow('injected');
    expect(await dump()).toEqual(before);
    expect(await logRows()).toEqual([]);
  });
});

test('without `expected` → 004 behavior (confirmed record: edits dropped, record kept)', async () => {
  await store.writeChange('person', 'update', P, { name: 'Edited' });
  await store.discard(P);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali', sync_state: 'synced' });
  expect(await logRows()).toEqual([]);
});
