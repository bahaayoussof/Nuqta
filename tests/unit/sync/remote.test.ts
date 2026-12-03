// T013: remote send/pull + error classification (contracts/sync-protocol.md §Operation → request →
// outcome, §Error classification) against the extended fake backends (T007).
import type { OutboxOp } from '@/services/local/accountStore';
import { noteRetryAfter } from '@/services/sync/retryAfter';
import { pullAll, sendOp } from '@/services/sync/remote';

import { fakeOccasions } from '../../helpers/fakeOccasionsBackend';
import { fakePersons } from '../../helpers/fakePersonsBackend';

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
