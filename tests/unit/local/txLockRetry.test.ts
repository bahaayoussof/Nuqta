// Device finding 2026-12-02: expo-sqlite's exclusive transaction uses its own connection without a
// busy timeout, so "database is locked" (engine writing on the main connection) failed user
// actions such as Keep mine. The rolled-back transaction is retried.
import { createAccountStore } from '@/services/local/accountStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

jest.mock('@/services/auth/supabaseClient', () => ({ supabase: {} }));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));

const P = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const person = { name: 'Ali', phone: null, relationship: null, notes: null };
const locked = () =>
  Object.assign(new Error("Call to function 'NativeStatement.finalizeAsync' has been rejected."), {
    cause: new Error('Error code : database is locked'),
  });

test('a locked exclusive transaction is retried and the write lands once', async () => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  const real = db.withExclusiveTransactionAsync.bind(db);
  let failures = 2;
  db.withExclusiveTransactionAsync = (fn) => (failures-- > 0 ? Promise.reject(locked()) : real(fn));

  await store.writeChange('person', 'create', P, person);

  expect(failures).toBe(-1);
  expect(await store.get('person', P)).toMatchObject({ name: 'Ali' });
  expect(await store.ops(P)).toHaveLength(1);
  db.close();
});

// followup-006-discard-confirm-noop: every Needs Attention action triggers an engine pass, whose
// full pull (2,007 transactions on device) holds one exclusive transaction for longer than the
// retry budget. A Discard confirmed meanwhile failed as "database is locked" — an error the screen
// does not map, so the tap looked like a no-op and the store was unchanged.
test('a user write waits for a long engine transaction instead of failing as locked', async () => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  const T = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  const stamp = { archived_at: null, created_at: 'x', updated_at: 'x', version: 1, last_op_id: null };
  await store.applyPull('person', [{ id: P, ...person, ...stamp }]);
  await store.writeChange('transaction', 'create', T, {
    person_id: P,
    occasion_id: null,
    direction: 'RECEIVED',
    amount_minor: 100,
    transaction_date: '2026-12-01',
    note: null,
  });
  const [head] = await store.ops(T);
  await store.markInFlight(head!);
  await store.markBlocked(head!, 'id_collision');

  // expo-sqlite: each exclusive transaction has its own connection without a busy timeout, so a
  // second one fails at once while another is open.
  const real = db.withExclusiveTransactionAsync.bind(db);
  let open = false;
  let hold: Promise<void> | null = null;
  db.withExclusiveTransactionAsync = async (fn) => {
    if (open) throw locked();
    open = true;
    const held = hold;
    hold = null;
    try {
      await real(async (tx) => {
        await fn(tx);
        await held;
      });
    } finally {
      open = false;
    }
  };

  jest.useFakeTimers();
  try {
    let release!: () => void;
    hold = new Promise<void>((resolve) => (release = resolve));
    const pull = store.applyPull('person', [{ id: P, ...person, ...stamp, version: 2 }]);
    const discard = store.discard(T).then(
      () => 'ok',
      (e: unknown) => e,
    );
    await jest.advanceTimersByTimeAsync(10_000); // past the whole retry budget (≈ 5 s)
    release();
    await pull;
    expect(await discard).toBe('ok');
  } finally {
    jest.useRealTimers();
  }
  expect(await store.ops(T)).toEqual([]);
  expect(await store.get('transaction', T)).toBeNull();
  db.close();
});

test('other errors are not retried', async () => {
  const db = openNodeSqliteDb();
  const store = await createAccountStore(db, 'user-a');
  let calls = 0;
  db.withExclusiveTransactionAsync = () => {
    calls += 1;
    return Promise.reject(new Error('constraint failed'));
  };
  await expect(store.writeChange('person', 'create', P, person)).rejects.toThrow('constraint failed');
  expect(calls).toBe(1);
  db.close();
});
