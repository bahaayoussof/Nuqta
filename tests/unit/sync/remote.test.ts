// T013: remote send/pull + error classification (contracts/sync-protocol.md §Operation → request →
// outcome, §Error classification) against the extended fake backends (T007).
import type { OutboxOp } from '@/services/local/accountStore';
import { noteRetryAfter } from '@/services/sync/retryAfter';
import { pullAll, sendOp } from '@/services/sync/remote';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';
import { fakeTransactions } from '../../helpers/fakeTransactionsBackend';

const mockRefreshSession = jest.fn();

jest.mock('@/services/auth/supabaseClient', () => {
  const { fakePersons: persons } = jest.requireActual('../../helpers/fakePersonsBackend');
  const { fakeOccasions: occasions } = jest.requireActual('../../helpers/fakeOccasionsBackend');
  return {
    supabase: {
      from: (table: string) =>
        table === 'persons' ? persons.supabase.from(table) : occasions.supabase.from(table),
      auth: { refreshSession: (...args: unknown[]) => mockRefreshSession(...args) },
    },
  };
});

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OWNER = 'user-a'; // the fakes' default signed-in user
let seq = 0;

function op(kind: OutboxOp['kind'], payload: object, over: Partial<OutboxOp> = {}): OutboxOp {
  seq += 1;
  return {
    seq,
    op_id: `op-${seq}`,
    entity: 'person',
    entity_id: P,
    kind,
    payload: JSON.stringify(payload),
    state: 'in_flight',
    attempts: 1,
    next_attempt_at: 0,
    last_error: null,
    created_at: 0,
    ...over,
  };
}

const create = () => op('create', { name: 'Ali', phone: null, relationship: null, notes: null });

beforeEach(() => {
  fakePersons.reset();
  fakeOccasions.reset();
  mockRefreshSession.mockReset().mockResolvedValue({ data: {}, error: null });
});

describe('error classification', () => {
  test.each([
    ['network', { outcome: 'retry', category: 'network' }],
    ['timeout', { outcome: 'retry', category: 'timeout' }],
    ['server_error', { outcome: 'retry', category: 'server_error' }],
    ['rate_limited', { outcome: 'retry', category: 'rate_limited' }],
    ['unknown', { outcome: 'retry', category: 'unknown_error' }],
  ] as const)('%s', async (failure, expected) => {
    fakePersons.failNext(failure);
    expect(await sendOp(create(), null, OWNER)).toEqual(expected);
  });

  test('429 carries Retry-After when the transport saw it', async () => {
    noteRetryAfter('7');
    fakePersons.failNext('rate_limited');
    expect(await sendOp(create(), null, OWNER)).toEqual({
      outcome: 'retry',
      category: 'rate_limited',
      retryAfterMs: 7000,
    });
  });

  test('23514 check violation → blocked validation', async () => {
    const bad = op('create', { name: ' padded ', phone: null, relationship: null, notes: null });
    expect(await sendOp(bad, null, OWNER)).toEqual({ outcome: 'blocked', category: 'validation' });
  });

  test('401 → refreshSession once, retry once → success', async () => {
    fakePersons.failNext('unauthorized');
    const result = await sendOp(create(), null, OWNER);
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ outcome: 'confirmed', row: { id: P, version: 1 } });
  });

  test('401 with a rejected refresh → auth_required, nothing sent again', async () => {
    mockRefreshSession.mockResolvedValue({ data: {}, error: { message: 'invalid refresh token' } });
    fakePersons.failNext('unauthorized');
    expect(await sendOp(create(), null, OWNER)).toEqual({ outcome: 'auth_required' });
    expect(fakePersons.rows.size).toBe(0);
  });
});

describe('create', () => {
  test('201 → confirmed with the server row, client id and last_op_id', async () => {
    const o = create();
    const result = await sendOp(o, null, OWNER);
    expect(result).toMatchObject({ outcome: 'confirmed', row: { id: P, last_op_id: o.op_id } });
  });

  test('23505 and row visible (applied, response lost) → confirmed', async () => {
    fakePersons.applyThenDrop();
    const o = create();
    expect(await sendOp(o, null, OWNER)).toEqual({ outcome: 'retry', category: 'network' });
    expect(await sendOp(o, null, OWNER)).toMatchObject({ outcome: 'confirmed', row: { id: P } });
    expect(fakePersons.rows.size).toBe(1);
  });

  test('23505 and row invisible (another owner) → blocked server_error', async () => {
    fakePersons.signInAs('user-b');
    fakePersons.seed({ id: P, name: 'Theirs' });
    fakePersons.signInAs('user-a');
    expect(await sendOp(create(), null, OWNER)).toEqual({ outcome: 'blocked', category: 'server_error' });
  });

  test('session switched to another account → RLS rejects, no row in either account', async () => {
    fakePersons.signInAs('user-b');
    expect(await sendOp(create(), null, OWNER)).toEqual({ outcome: 'blocked', category: 'forbidden' });
    expect(fakePersons.rows.size).toBe(0);
  });
});

describe('update', () => {
  test('sends only payload fields + last_op_id, guarded by version → confirmed', async () => {
    fakePersons.seed({ id: P, name: 'Ali' });
    const o = op('update', { phone: '01012345678' });
    const result = await sendOp(o, 1, OWNER);
    expect(result).toMatchObject({
      outcome: 'confirmed',
      row: { phone: '01012345678', version: 2 },
    });
    expect(fakePersons.updates).toEqual([{ id: P, columns: ['phone', 'last_op_id'] }]);
  });

  test('0 rows with own last_op_id (applied, response lost) → confirmed', async () => {
    fakePersons.seed({ id: P, name: 'Ali' });
    const o = op('update', { name: 'Ali2' });
    fakePersons.applyThenDrop();
    await sendOp(o, 1, OWNER);
    expect(await sendOp(o, 1, OWNER)).toMatchObject({ outcome: 'confirmed', row: { version: 2 } });
  });

  test('0 rows, archived remotely → blocked archived_remotely', async () => {
    fakePersons.seed({ id: P, name: 'Ali', archived_at: '2026-01-01T00:00:00Z' });
    expect(await sendOp(op('update', { name: 'X' }), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'archived_remotely',
    });
  });

  test('0 rows, version moved → blocked conflict', async () => {
    fakePersons.seed({ id: P, name: 'Ali' });
    fakePersons.bumpBehind(P, { notes: 'other device' });
    expect(await sendOp(op('update', { name: 'X' }), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'conflict',
    });
    expect(fakePersons.rows.get(P)?.name).toBe('Ali');
  });

  test('0 rows, missing → blocked not_found', async () => {
    expect(await sendOp(op('update', { name: 'X' }), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'not_found',
    });
  });
});

describe('archive', () => {
  test('1 row → confirmed archived', async () => {
    fakePersons.seed({ id: P, name: 'Ali' });
    const result = await sendOp(op('archive', {}), 1, OWNER);
    expect(result).toMatchObject({ outcome: 'confirmed', row: { version: 2 } });
    expect(fakePersons.rows.get(P)?.archived_at).not.toBeNull();
  });

  test('0 rows, already archived → confirmed', async () => {
    fakePersons.seed({ id: P, name: 'Ali', archived_at: '2026-01-01T00:00:00Z' });
    expect(await sendOp(op('archive', {}), 1, OWNER)).toMatchObject({ outcome: 'confirmed' });
  });

  test('0 rows, version moved → blocked conflict', async () => {
    fakePersons.seed({ id: P, name: 'Ali' });
    fakePersons.bumpBehind(P);
    expect(await sendOp(op('archive', {}), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'conflict',
    });
  });

  test('0 rows, missing → blocked not_found', async () => {
    expect(await sendOp(op('archive', {}), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'not_found',
    });
  });
});

test('occasions route to their own table', async () => {
  const o = op(
    'create',
    { title: 'Wedding', type: 'wedding', occasion_date: null, notes: null },
    {
      entity: 'occasion',
    },
  );
  expect(await sendOp(o, null, OWNER)).toMatchObject({ outcome: 'confirmed', row: { title: 'Wedding' } });
  expect(fakeOccasions.rows.size).toBe(1);
  expect(fakePersons.rows.size).toBe(0);
});

test('pullAll returns own rows of both tables including archived', async () => {
  fakePersons.seed({ name: 'A' });
  fakePersons.seed({ name: 'B', archived_at: '2026-01-01T00:00:00Z' });
  fakeOccasions.seed({ title: 'W' });
  fakePersons.signInAs('user-b');
  fakePersons.seed({ name: 'Theirs' });
  fakePersons.signInAs('user-a');
  const result = await pullAll();
  expect(result.outcome).toBe('ok');
  if (result.outcome !== 'ok') return;
  expect(result.rows.person.map((r) => r.name).sort()).toEqual(['A', 'B']);
  expect(result.rows.occasion).toHaveLength(1);
});

test('pullAll failure is classified', async () => {
  fakePersons.failNext('network');
  expect(await pullAll()).toEqual({ outcome: 'retry', category: 'network' });
});

// --- 006 T029: transactions ---------------------------------------------------------------------

describe('transactions (006)', () => {
  const T = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
  const O = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const fields = {
    person_id: P,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 1000,
    transaction_date: '2026-12-01',
    note: null,
  };
  const txOp = (kind: OutboxOp['kind'], payload: object) => op(kind, payload, { entity: 'transaction', entity_id: T });

  beforeEach(() => {
    fakePersons.seed({ id: P, name: 'Ali' });
  });

  test('create → insert with client id, user_id, last_op_id; confirmed with version 1', async () => {
    const o = txOp('create', fields);
    const result = await sendOp(o, null, OWNER);
    expect(result).toMatchObject({ outcome: 'confirmed', row: { id: T, version: 1, last_op_id: o.op_id, amount_minor: 1000 } });
    expect(fakeTransactions.rows.get(T)).toMatchObject({ user_id: OWNER });
  });

  test('update and archive carry the version guard and archived_at is null (C1)', async () => {
    fakeTransactions.seed({ id: T, person_id: P });
    expect(await sendOp(txOp('update', { amount_minor: 5 }), 1, OWNER)).toMatchObject({
      outcome: 'confirmed',
      row: { amount_minor: 5, version: 2 },
    });
    expect(await sendOp(txOp('archive', {}), 2, OWNER)).toMatchObject({ outcome: 'confirmed', row: { version: 3 } });
    expect(fakeTransactions.updates.map((u) => [u.columns, u.eq, u.is])).toEqual([
      [['amount_minor', 'last_op_id'], { id: T, version: 1 }, { archived_at: null }],
      [['archived_at', 'last_op_id'], { id: T, version: 2 }, { archived_at: null }],
    ]);
  });

  test('23503 (unknown or other-user person/occasion) → blocked dependency_missing', async () => {
    expect(await sendOp(txOp('create', { ...fields, occasion_id: O }), null, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'dependency_missing',
    });
    fakeOccasions.signInAs('user-b');
    fakeOccasions.seed({ id: O, title: 'Theirs' });
    expect(await sendOp(txOp('create', { ...fields, occasion_id: O }), null, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'dependency_missing',
    });
    fakeTransactions.seed({ id: T, person_id: P });
    expect(await sendOp(txOp('update', { person_id: 'missing' }), 1, OWNER)).toEqual({
      outcome: 'blocked',
      category: 'dependency_missing',
    });
  });

  test('create 23505 + row not visible → blocked id_collision; person keeps server_error', async () => {
    fakeTransactions.signInAs('user-b');
    fakeTransactions.seed({ id: T, person_id: 'theirs' });
    fakeTransactions.signInAs('user-a');
    expect(await sendOp(txOp('create', fields), null, OWNER)).toEqual({ outcome: 'blocked', category: 'id_collision' });
  });

  test('create 23505 + row visible (lost response) → confirmed, one row', async () => {
    const o = txOp('create', fields);
    fakeTransactions.applyThenDrop();
    expect(await sendOp(o, null, OWNER)).toEqual({ outcome: 'retry', category: 'network' });
    expect(await sendOp(o, null, OWNER)).toMatchObject({ outcome: 'confirmed', row: { id: T } });
    expect(fakeTransactions.rows.size).toBe(1);
  });
});

describe('pullAll paging (006 R8)', () => {
  const id = (n: number) => `t-${String(n).padStart(5, '0')}`;
  const seedTx = (n: number) => {
    for (let i = 1; i <= n; i += 1) fakeTransactions.seed({ id: id(i), person_id: P });
  };
  const txPages = () => fakeTransactions.requests.filter((r) => r.op === 'select');

  test('server cap 3 < requested page 1 000: every row, in id order, ends on an empty page', async () => {
    seedTx(10);
    fakeTransactions.setMaxRows(3);
    const result = await pullAll();
    if (result.outcome !== 'ok') throw new Error(result.outcome);
    expect(result.rows.transaction.map((r) => r.id)).toEqual(Array.from({ length: 10 }, (_, i) => id(i + 1)));
    expect(txPages().map((r) => [r.gt, r.limit])).toEqual([
      [undefined, 1000],
      [id(3), 1000],
      [id(6), 1000],
      [id(9), 1000],
      [id(10), 1000],
    ]);
  });

  test.each([
    [2345, 4],
    [1000, 2],
    [2000, 3],
    [0, 1],
  ])('%i rows → all returned in %i requests (last page empty)', async (n, requests) => {
    seedTx(n);
    const result = await pullAll();
    if (result.outcome !== 'ok') throw new Error(result.outcome);
    expect(result.rows.transaction).toHaveLength(n);
    expect(new Set(result.rows.transaction.map((r) => r.id)).size).toBe(n);
    expect(txPages()).toHaveLength(requests);
  });

  test('failure on page 3 of transactions → the whole pull fails', async () => {
    seedTx(5);
    fakeTransactions.setMaxRows(2);
    fakeTransactions.failNext('server_error', 2);
    expect(await pullAll()).toEqual({ outcome: 'retry', category: 'server_error' });
    expect(txPages()).toHaveLength(3);
  });

  test('independent cursors per table', async () => {
    for (const n of ['p-1', 'p-2', 'p-3']) fakePersons.seed({ id: n, name: n });
    fakePersons.setMaxRows(2);
    seedTx(3);
    fakeTransactions.setMaxRows(1);
    const result = await pullAll();
    if (result.outcome !== 'ok') throw new Error(result.outcome);
    expect(result.rows.person.map((r) => r.id)).toEqual(['p-1', 'p-2', 'p-3']);
    expect(result.rows.transaction).toHaveLength(3);
    expect(txPages()[1]!.gt).toBe(id(1)); // not a persons id
  });

  test('server ignoring the cursor (repeated id) → failure, no rows returned', async () => {
    seedTx(3);
    fakeTransactions.setMaxRows(2);
    fakeTransactions.ignoreCursor();
    expect(await pullAll()).toEqual({ outcome: 'retry', category: 'server_error' });
  });
});

describe('pullAll reads the tables together', () => {
  test('all three tables are requested before any of them answers', async () => {
    const order: string[] = [];
    const supabase = jest.requireMock('@/services/auth/supabaseClient').supabase as {
      from: (table: string) => unknown;
    };
    const from = supabase.from;
    const spy = jest.spyOn(supabase, 'from').mockImplementation((table: string) => {
      order.push(`ask ${table}`);
      return from(table);
    });
    // Persons take three pages: read one table after another, they would be asked for 3 times first.
    fakePersons.seed({ name: 'A' });
    fakePersons.seed({ name: 'B' });
    fakePersons.setMaxRows(1);
    const result = await pullAll();
    spy.mockRestore();
    expect(result.outcome).toBe('ok');
    expect(order.slice(0, 3)).toEqual(['ask persons', 'ask occasions', 'ask transactions']);
  });

  test('several tables fail → the first table in entity order is reported', async () => {
    fakeTransactions.failNext('server_error');
    fakePersons.failNext('network');
    expect(await pullAll()).toEqual({ outcome: 'retry', category: 'network' });
  });

  test('401 on every table at once → one shared token refresh, then every table succeeds', async () => {
    let settle!: (value: { data: object; error: null }) => void;
    mockRefreshSession.mockImplementation(() => new Promise((resolve) => (settle = resolve)));
    fakePersons.seed({ name: 'A' });
    fakeOccasions.seed({ title: 'W' });
    fakePersons.failNext('unauthorized');
    fakeOccasions.failNext('unauthorized');
    fakeTransactions.failNext('unauthorized');
    const pull = pullAll();
    await new Promise((resolve) => setTimeout(resolve, 0));
    settle({ data: {}, error: null });
    const result = await pull;
    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(result.outcome).toBe('ok');
    if (result.outcome !== 'ok') return;
    expect(result.rows.person).toHaveLength(1);
    expect(result.rows.occasion).toHaveLength(1);
  });

  test('the shared refresh is rejected → auth_required, and a later 401 refreshes again', async () => {
    mockRefreshSession.mockResolvedValueOnce({
      data: {},
      error: { message: 'invalid refresh token' },
    });
    fakePersons.failNext('unauthorized');
    fakeOccasions.failNext('unauthorized');
    expect(await pullAll()).toEqual({ outcome: 'auth_required' });
    fakePersons.failNext('unauthorized');
    expect((await pullAll()).outcome).toBe('ok');
    expect(mockRefreshSession).toHaveBeenCalledTimes(2);
  });
});
