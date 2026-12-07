// T009: account store over a real SQLite (node:sqlite adapter). Contract:
// specs/004-offline-first/contracts/sync-protocol.md §Local store API, data-model §2–§3.
import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  type AccountStore,
  clearLocked,
  createAccountStore,
  getActiveLocalAccount,
  hasLockedStores,
  listInactiveStores,
  markLocked,
  setActiveLocalAccount,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';

import { type NodeSqliteDb, openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const person = { name: 'Ali', phone: '0100', relationship: null, notes: null };

function serverRow(over: Record<string, unknown> = {}) {
  return {
    id: P,
    ...person,
    archived_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    version: 1,
    last_op_id: null,
    ...over,
  };
}

let db: NodeSqliteDb;
let store: AccountStore;

beforeEach(async () => {
  await AsyncStorage.clear();
  db = openNodeSqliteDb();
  store = await createAccountStore(db, USER);
});
afterEach(() => db.close());

const ops = () =>
  db.getAllAsync<{ seq: number; kind: string; payload: string; state: string }>(
    'SELECT seq, kind, payload, state FROM outbox ORDER BY seq',
  );

/** A synced record P at server version 1. */
async function seedSynced(over: Record<string, unknown> = {}) {
  await store.applyPull('person', [serverRow(over)]);
}

/** Projection invariant: record = snapshot overlaid with every op in seq order. */
async function expectProjection(id = P) {
  const [rec] = await db.getAllAsync<Record<string, unknown>>(
    'SELECT * FROM persons WHERE id = ?',
    [id],
  );
  const all = await db.getAllAsync<{ kind: string; payload: string }>(
    'SELECT kind, payload FROM outbox WHERE entity_id = ? ORDER BY seq',
    [id],
  );
  const proj: Record<string, unknown> = rec.server_snapshot
    ? JSON.parse(rec.server_snapshot as string)
    : {};
  for (const op of all) {
    if (op.kind === 'archive') proj.archived_at = rec.archived_at;
    else Object.assign(proj, JSON.parse(op.payload));
  }
  for (const f of ['name', 'phone', 'relationship', 'notes', 'archived_at'] as const) {
    expect(rec[f]).toEqual(proj[f] ?? null);
  }
}

describe('writeChange', () => {
  test('create inserts record + op with all editable columns, pending', async () => {
    const rec = await store.writeChange('person', 'create', P, person);
    expect(rec).toMatchObject({ id: P, name: 'Ali', sync_state: 'pending' });
    const [op] = await ops();
    expect(op.kind).toBe('create');
    expect(JSON.parse(op.payload)).toEqual(person);
    await expectProjection();
  });

  test('is atomic: a failure inside the tx saves neither record nor op', async () => {
    await db.execAsync(
      "CREATE TRIGGER boom BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );
    await expect(store.writeChange('person', 'create', P, person)).rejects.toThrow();
    expect(await store.get('person', P)).toBeNull();
    expect(await ops()).toEqual([]);
  });

  test('update payload holds only changed fields; empty diff records no op', async () => {
    await seedSynced();
    await store.writeChange('person', 'update', P, { ...person, phone: '0199' });
    expect((await ops()).map((o) => JSON.parse(o.payload))).toEqual([{ phone: '0199' }]);
    await store.writeChange('person', 'update', P, { ...person, phone: '0199' });
    expect(await ops()).toHaveLength(1);
    await expectProjection();
  });

  test('seq strictly increasing', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('person', 'update', P, { name: 'B' });
    await store.writeChange('person', 'archive', P, {});
    const seqs = (await ops()).map((o) => o.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(3);
    await expectProjection();
  });

  test('edit of a validation-blocked record merges into its head op (new values win)', async () => {
    await seedSynced();
    await store.writeChange('person', 'update', P, { name: 'X', notes: 'n' });
    const [head] = await store.nextOps();
    await store.markInFlight(head);
    await store.markBlocked(head, 'validation');
    expect((await store.get('person', P))?.sync_state).toBe('blocked');

    await store.writeChange('person', 'update', P, { name: 'Y' });
    const all = await ops();
    expect(all).toHaveLength(1);
    expect(JSON.parse(all[0].payload)).toEqual({ name: 'Y', notes: 'n' });
    expect(all[0].state).toBe('pending');
    expect((await store.get('person', P))?.sync_state).toBe('pending');
    await expectProjection();
  });
});

describe('queue and confirmation', () => {
  test('nextOps returns only the head op per record, in seq order', async () => {
    const Q = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('person', 'create', Q, { ...person, name: 'Q' });
    await store.writeChange('person', 'update', P, { name: 'P2' });
    const next = await store.nextOps();
    expect(next.map((o) => [o.entity_id, o.kind])).toEqual([
      [P, 'create'],
      [Q, 'create'],
    ]);
  });

  test('confirm deletes op, adopts server row, remaining ops re-overlay only their own fields', async () => {
    await seedSynced();
    await store.writeChange('person', 'update', P, { phone: '0199' });
    await store.writeChange('person', 'update', P, { notes: 'mine' });
    const [head] = await store.nextOps();
    await store.markInFlight(head);
    // Server accepted the phone change and meanwhile has a newer relationship.
    await store.confirm(head, serverRow({ phone: '0199', relationship: 'friend', version: 2 }));

    const rec = await store.get('person', P);
    expect(rec).toMatchObject({
      phone: '0199',
      relationship: 'friend',
      notes: 'mine',
      server_version: 2,
      sync_state: 'pending',
    });
    expect(await ops()).toHaveLength(1);
    await expectProjection();
  });

  test('applyPull skips records with ops', async () => {
    await seedSynced();
    await store.writeChange('person', 'update', P, { name: 'Local' });
    await store.applyPull('person', [serverRow({ name: 'Server', version: 3 })]);
    expect((await store.get('person', P))?.name).toBe('Local');
  });

  test('resetInFlight returns in_flight ops to pending', async () => {
    await store.writeChange('person', 'create', P, person);
    const [head] = await store.nextOps();
    await store.markInFlight(head);
    await store.resetInFlight();
    expect((await ops())[0].state).toBe('pending');
  });

  test('status: unsynchronized = pending + in_flight + blocked', async () => {
    const Q = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const R = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    await store.writeChange('person', 'create', P, person);
    await store.writeChange('person', 'create', Q, person);
    await store.writeChange('person', 'create', R, person);
    const [a, b] = await store.nextOps();
    await store.markInFlight(a);
    await store.markInFlight(b);
    await store.markBlocked(b, 'validation');
    expect(await store.status()).toEqual({
      pending: 1,
      inFlight: 1,
      blocked: 1,
      unsynchronized: 3,
      paused: null,
      lastError: null,
    });
    await store.markRetry(a, 'network', 0);
    expect((await store.status()).lastError).toBe('network');
  });
});

describe('recovery actions', () => {
  test('discard restores server_snapshot', async () => {
    await seedSynced();
    await store.writeChange('person', 'update', P, { name: 'Bad' });
    await store.discard(P);
    expect(await store.get('person', P)).toMatchObject({ name: 'Ali', sync_state: 'synced' });
    expect(await ops()).toEqual([]);
  });

  test('discard deletes a never-created record', async () => {
    await store.writeChange('person', 'create', P, person);
    await store.discard(P);
    expect(await store.get('person', P)).toBeNull();
  });

  async function conflictOn(...edits: Record<string, string | null>[]) {
    await seedSynced();
    for (const e of edits) await store.writeChange('person', 'update', P, e);
    const [head] = await store.nextOps();
    await store.markInFlight(head);
    await store.markBlocked(head, 'conflict');
  }

  test('resolveKeepMine: new snapshot, local fields kept, head op pending', async () => {
    await conflictOn({ phone: '0199' });
    await store.resolveKeepMine(P, serverRow({ notes: 'server', version: 5 }));
    expect(await store.get('person', P)).toMatchObject({
      phone: '0199',
      notes: 'server',
      server_version: 5,
      sync_state: 'pending',
    });
    expect((await ops()).map((o) => [JSON.parse(o.payload), o.state])).toEqual([
      [{ phone: '0199' }, 'pending'],
    ]);
    await expectProjection();
  });

  test('resolveKeepMine net-unchanged exclusion: changed and changed back keeps the server value', async () => {
    await conflictOn({ name: 'Tmp', phone: '0199' }, { name: 'Ali' });
    await store.resolveKeepMine(P, serverRow({ name: 'ServerName', version: 5 }));
    const rec = await store.get('person', P);
    expect(rec).toMatchObject({ name: 'ServerName', phone: '0199' });
    // The second op only touched `name` → emptied → deleted.
    expect((await ops()).map((o) => JSON.parse(o.payload))).toEqual([{ phone: '0199' }]);
    await expectProjection();
  });

  test('resolveKeepMine with every field unchanged resolves to synced with no op', async () => {
    await conflictOn({ name: 'Tmp' }, { name: 'Ali' });
    await store.resolveKeepMine(P, serverRow({ notes: 'server', version: 5 }));
    expect(await ops()).toEqual([]);
    expect(await store.get('person', P)).toMatchObject({ notes: 'server', sync_state: 'synced' });
  });

  test('resolveKeepMine keeps queued archive ops', async () => {
    await conflictOn({ name: 'Tmp' }, { name: 'Ali' });
    await store.writeChange('person', 'archive', P, {});
    await store.resolveKeepMine(P, serverRow({ version: 5 }));
    expect((await ops()).map((o) => [o.kind, o.state])).toEqual([['archive', 'pending']]);
    expect((await store.get('person', P))?.archived_at).not.toBeNull();
  });

  test('resolveUseSaved drops all ops and adopts the server row', async () => {
    await conflictOn({ phone: '0199' });
    await store.resolveUseSaved(P, serverRow({ notes: 'server', version: 5 }));
    expect(await ops()).toEqual([]);
    expect(await store.get('person', P)).toMatchObject({
      phone: '0100',
      notes: 'server',
      server_version: 5,
      sync_state: 'synced',
    });
  });
});

describe('meta and ownership', () => {
  test('a foreign file refuses to open with owner_mismatch', async () => {
    const error = await createAccountStore(db, OTHER).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LocalStoreError);
    expect((error as LocalStoreError).category).toBe('owner_mismatch');
  });

  test('pauseSync / resumeSync; account_deleted is permanent', async () => {
    await store.pauseSync('auth_required');
    expect((await store.status()).paused).toBe('auth_required');
    await store.resumeSync();
    expect((await store.status()).paused).toBeNull();
    await store.writeChange('person', 'create', P, person);
    await store.markAccountDeleted();
    await expect(store.resumeSync()).rejects.toThrow();
    expect((await store.status()).paused).toBe('account_deleted');
    expect(await ops()).toHaveLength(1); // ops kept, never sent
  });

  test('a pause only escalates; resume lifts auth_required only (T037)', async () => {
    await store.pauseSync('auth_required');
    await store.pauseSync('deletion_pending');
    await store.pauseSync('auth_required');
    expect((await store.status()).paused).toBe('deletion_pending');
    await expect(store.resumeSync()).rejects.toThrow();
    expect((await store.status()).paused).toBe('deletion_pending');
    await store.markAccountDeleted();
    await store.pauseSync('deletion_pending');
    expect((await store.status()).paused).toBe('account_deleted');
  });

  test('initialize writes rows and profile in one tx', async () => {
    await store.initialize({ person: [serverRow()], occasion: [] }, { id: USER });
    expect(await store.isInitialized()).toBe(true);
    expect(await store.list('person')).toHaveLength(1);
    expect(await store.profile()).toEqual({ id: USER });
  });
});

describe('device state (AsyncStorage)', () => {
  test('markLocked / clearLocked / hasLockedStores', async () => {
    expect(await hasLockedStores()).toBe(false);
    await markLocked(OTHER);
    expect(await hasLockedStores()).toBe(true);
    expect((await listInactiveStores())[0]).toMatchObject({ userId: OTHER });
    await clearLocked(OTHER);
    expect(await hasLockedStores()).toBe(false);
  });

  test('corrupt or older-shape values never throw', async () => {
    await AsyncStorage.setItem('nuqta.lockedStores', '{not json');
    expect(await hasLockedStores()).toBe(false);
    await AsyncStorage.setItem('nuqta.lockedStores', JSON.stringify([OTHER, 42, { x: 1 }]));
    expect(await listInactiveStores()).toEqual([{ userId: OTHER, inactiveSince: null }]);
  });

  test('switching the current account makes the previous one inactive', async () => {
    await setActiveLocalAccount(USER);
    expect(await getActiveLocalAccount()).toBe(USER);
    await setActiveLocalAccount(OTHER);
    expect(await getActiveLocalAccount()).toBe(OTHER);
    expect((await listInactiveStores()).map((e) => e.userId)).toEqual([USER]);
    await setActiveLocalAccount(USER); // back: USER current again, OTHER inactive
    expect((await listInactiveStores()).map((e) => e.userId)).toEqual([OTHER]);
  });
});

// --- 005 T027a: transactions in the store -------------------------------------------------------

describe('transactions (005)', () => {
  const tx = (over: Record<string, string | number | null> = {}) => ({
    person_id: 'p1',
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 100000,
    transaction_date: '2026-12-01',
    note: null,
    ...over,
  });

  async function captured() {
    const raw = openNodeSqliteDb();
    const sql: string[] = [];
    const spy = {
      ...raw,
      getAllAsync: <T,>(q: string, p?: (string | number | null)[]) => {
        sql.push(q);
        return raw.getAllAsync<T>(q, p);
      },
      runAsync: (q: string, p?: (string | number | null)[]) => {
        sql.push(q);
        return raw.runAsync(q, p);
      },
    };
    const s = await createAccountStore(spy, USER);
    return { raw, s, sql };
  }

  test('writeChange / rebase work on transaction: create, field-scoped update, archive', async () => {
    const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
    const created = await store.writeChange('transaction', 'create', T, tx());
    expect(created).toMatchObject({ id: T, amount_minor: 100000, sync_state: 'pending' });
    const updated = await store.writeChange('transaction', 'update', T, tx({ amount_minor: 40000 }));
    expect(updated).toMatchObject({ amount_minor: 40000, person_id: 'p1' });
    const ops = await store.ops(T);
    expect(ops.map((o) => [o.entity, o.kind, JSON.parse(o.payload)])).toEqual([
      ['transaction', 'create', tx()],
      ['transaction', 'update', { amount_minor: 40000 }],
    ]);
    const archived = await store.writeChange('transaction', 'archive', T, {});
    expect(archived?.archived_at).not.toBeNull();
    expect(await store.list('transaction')).toEqual([]);
    expect(await store.get('transaction', T)).not.toBeNull(); // never physically removed
  });

  test('balances(): no sum(), bigint per person over active rows, archived person included', async () => {
    const { raw, s, sql } = await captured();
    await s.writeChange('transaction', 'create', 't1', tx({ amount_minor: 100000 }));
    await s.writeChange('transaction', 'create', 't2', tx({ direction: 'PAID', amount_minor: 40000 }));
    await s.writeChange('transaction', 'create', 't3', tx({ person_id: 'p2', direction: 'PAID', amount_minor: 5 }));
    await s.writeChange('transaction', 'create', 't4', tx({ amount_minor: 999 }));
    await s.writeChange('transaction', 'archive', 't4', {}); // archived transaction excluded
    // An archived person keeps its balance: no join with persons.
    await s.applyPull('person', [serverRow({ id: 'p2', archived_at: '2026-11-01T00:00:00Z' })]);

    sql.length = 0;
    const map = await s.balances();
    expect(sql.join('\n')).not.toMatch(/sum\(/i);
    expect(map.get('p1')).toEqual({ balanceMinor: 60000n, status: 'positive' });
    expect(map.get('p2')).toEqual({ balanceMinor: -5n, status: 'negative' });
    expect(map.has('p3')).toBe(false);
    expect(() => JSON.stringify(map.get('p1'))).toThrow(/BigInt/);
    raw.close();
  });

  test('occasionCounts(): active transactions per occasion', async () => {
    await store.writeChange('transaction', 'create', 't1', tx({ occasion_id: 'o1' }));
    await store.writeChange('transaction', 'create', 't2', tx({ occasion_id: 'o1' }));
    await store.writeChange('transaction', 'create', 't3', tx({ occasion_id: 'o2' }));
    await store.writeChange('transaction', 'create', 't4', tx({ occasion_id: 'o2' }));
    await store.writeChange('transaction', 'create', 't5', tx());
    await store.writeChange('transaction', 'archive', 't4', {});
    const counts = await store.occasionCounts();
    expect(counts.get('o1')).toBe(2);
    expect(counts.get('o2')).toBe(1);
    expect(counts.size).toBe(2);
  });
});

// --- 006 T027b: sync actions on transactions ----------------------------------------------------

describe('transactions sync (006)', () => {
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const P2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const fields = {
    person_id: P,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
  };
  const txRow = (over: Record<string, unknown> = {}) => ({
    id: T,
    ...fields,
    archived_at: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    version: 1,
    last_op_id: null,
    ...over,
  });
  const snap = async () => JSON.parse((await store.get('transaction', T))!.server_snapshot!);

  test('applyPull and confirm', async () => {
    await store.applyPull('transaction', [txRow()]);
    expect(await store.get('transaction', T)).toMatchObject({ server_version: 1, sync_state: 'synced' });
    await store.writeChange('transaction', 'update', T, { amount_minor: 2000 });
    const [head] = await store.ops(T);
    await store.confirm(head!, txRow({ amount_minor: 2000, version: 2 }));
    expect(await store.get('transaction', T)).toMatchObject({ amount_minor: 2000, server_version: 2, sync_state: 'synced' });
  });

  test('resolveKeepMine / resolveUseSaved locate a transaction', async () => {
    await store.applyPull('transaction', [txRow()]);
    await store.writeChange('transaction', 'update', T, { note: 'mine' });
    const [head] = await store.ops(T);
    await store.markInFlight(head!);
    await store.markBlocked(head!, 'conflict');
    await store.resolveKeepMine(T, txRow({ amount_minor: 7, version: 3 }));
    expect(await store.get('transaction', T)).toMatchObject({ note: 'mine', amount_minor: 7, server_version: 3, sync_state: 'pending' });
    await store.resolveUseSaved(T, txRow({ amount_minor: 8, version: 4 }));
    expect(await store.get('transaction', T)).toMatchObject({ note: null, amount_minor: 8, sync_state: 'synced' });
    expect(await store.ops(T)).toEqual([]);
  });

  test('locate covers transactions: retry and discard', async () => {
    await store.writeChange('transaction', 'create', T, fields);
    const [head] = await store.ops(T);
    await store.markInFlight(head!);
    await store.markBlocked(head!, 'validation');
    await store.retry(T);
    expect((await store.ops(T))[0]).toMatchObject({ state: 'pending', attempts: 0 });
    await store.discard(T);
    expect(await store.get('transaction', T)).toBeNull();
  });

  test('initialize writes persons, occasions and transactions', async () => {
    await store.initialize(
      {
        person: [serverRow()],
        occasion: [{ id: O, title: 'W', type: 'wedding', occasion_date: null, notes: null, archived_at: null, created_at: 'x', updated_at: 'x', version: 1 }],
        transaction: [txRow({ occasion_id: O })],
      },
      { id: USER },
    );
    expect(await store.list('transaction')).toHaveLength(1);
    expect(await store.list('occasion')).toHaveLength(1);
  });

  test('E2: server_snapshot.person_id unchanged after local re-points (writeChange / rebase)', async () => {
    await store.applyPull('transaction', [txRow()]);
    await store.writeChange('transaction', 'update', T, { person_id: P2 });
    await store.writeChange('transaction', 'update', T, { person_id: P });
    await store.writeChange('transaction', 'update', T, { person_id: P2, note: 'n' });
    expect((await store.get('transaction', T))!.person_id).toBe(P2);
    expect((await snap()).person_id).toBe(P);
  });
});
