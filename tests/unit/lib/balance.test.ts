import {
  deriveBalance,
  deriveBalanceFromTotals,
  deriveTotals,
  type BalanceInput,
} from '@/lib/balance';
import { createLocalStore } from '@/services/db/localStore';

import { openNodeSqliteDb } from '../../helpers/nodeSqliteDb';

/**
 * T006 — balance = total_received − total_paid (specs/domain-model.md), integer minor units.
 * 005 T022: accumulated in BigInt (research R9) — `balanceMinor` is a `bigint`, exact for any count.
 */

describe('deriveBalance', () => {
  it('no transactions → 0n, settled', () => {
    expect(deriveBalance([])).toEqual({ balanceMinor: 0n, status: 'settled' });
  });

  it('all received → positive', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 50000 },
        { direction: 'RECEIVED', amountMinor: 25050 },
      ]),
    ).toEqual({ balanceMinor: 75050n, status: 'positive' });
  });

  it('all paid → negative', () => {
    expect(deriveBalance([{ direction: 'PAID', amountMinor: 120000 }])).toEqual({
      balanceMinor: -120000n,
      status: 'negative',
    });
  });

  it('mixed: received more → positive, paid more → negative', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 100000 },
        { direction: 'PAID', amountMinor: 50000 },
      ]),
    ).toEqual({ balanceMinor: 50000n, status: 'positive' });
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 10000 },
        { direction: 'PAID', amountMinor: 35000 },
      ]),
    ).toEqual({ balanceMinor: -25000n, status: 'negative' });
  });

  it('exactly equal → 0n, settled', () => {
    expect(
      deriveBalance([
        { direction: 'RECEIVED', amountMinor: 150000 },
        { direction: 'PAID', amountMinor: 150000 },
      ]),
    ).toEqual({ balanceMinor: 0n, status: 'settled' });
  });

  it('stays an exact integer (no float drift: 10 + 20 minor units)', () => {
    const { balanceMinor } = deriveBalance([
      { direction: 'RECEIVED', amountMinor: 10 },
      { direction: 'RECEIVED', amountMinor: 20 },
    ]);
    expect(balanceMinor).toBe(30n);
  });

  it('returns a bigint for every input', () => {
    for (const rows of [[], [{ direction: 'PAID', amountMinor: 1 }]] as BalanceInput[][]) {
      expect(typeof deriveBalance(rows).balanceMinor).toBe('bigint');
    }
  });

  it('10 000 × max amount is exact', () => {
    const rows = Array.from({ length: 10_000 }, () => ({
      direction: 'RECEIVED' as const,
      amountMinor: 1_000_000_000,
    }));
    expect(deriveBalance(rows).balanceMinor).toBe(10_000_000_000_000n);
  });

  it('a generator of 9 007 200 × RECEIVED 10⁹ → 9007200000000000n (beyond 2^53)', () => {
    function* rows(): Generator<BalanceInput> {
      for (let i = 0; i < 9_007_200; i++)
        yield { direction: 'RECEIVED', amountMinor: 1_000_000_000 };
    }
    expect(deriveBalance(rows())).toEqual({ balanceMinor: 9007200000000000n, status: 'positive' });
  });

  it('near-cancel beyond 2^53 → 1n positive; equal → 0n settled', () => {
    function* rows(extra: number): Generator<BalanceInput> {
      for (let i = 0; i < 9_007_200; i++)
        yield { direction: 'RECEIVED', amountMinor: 1_000_000_000 };
      if (extra) yield { direction: 'RECEIVED', amountMinor: extra };
      for (let i = 0; i < 9_007_200; i++) yield { direction: 'PAID', amountMinor: 1_000_000_000 };
    }
    expect(deriveBalance(rows(1))).toEqual({ balanceMinor: 1n, status: 'positive' });
    expect(deriveBalance(rows(0))).toEqual({ balanceMinor: 0n, status: 'settled' });
  });
});

describe('deriveBalanceFromTotals', () => {
  it('subtracts exactly in BigInt, beyond 2^53', () => {
    expect(deriveBalanceFromTotals(9007199254740993n, 0n)).toEqual({
      balanceMinor: 9007199254740993n,
      status: 'positive',
    });
    expect(deriveBalanceFromTotals(9007199254740993n, 9007199254740992n)).toEqual({
      balanceMinor: 1n,
      status: 'positive',
    });
    expect(deriveBalanceFromTotals(0n, 9007199254740993n)).toEqual({
      balanceMinor: -9007199254740993n,
      status: 'negative',
    });
    expect(deriveBalanceFromTotals(5n, 5n)).toEqual({ balanceMinor: 0n, status: 'settled' });
  });

  it('returns a bigint, never a float', () => {
    expect(typeof deriveBalanceFromTotals(1n, 0n).balanceMinor).toBe('bigint');
  });
});

describe('balances: the SQL aggregate path (L2)', () => {
  const tx = (id: string, person: string, direction: string, amount: number) =>
    `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
       transaction_date, note, archived_at, created_at, updated_at)
     VALUES ('${id}', '${person}', NULL, '${direction}', ${amount}, '2026-12-01', NULL, NULL, 'c', 'u')`;

  it('sums each person’s active transactions in BigInt, and skips archived ones', async () => {
    const db = openNodeSqliteDb();
    const store = await createLocalStore(db);
    await store.writeChange('person', 'create', 'p1', { name: 'Amal' });
    await store.writeChange('person', 'create', 'p2', { name: 'Basma' });
    await db.execAsync(
      [
        tx('t1', 'p1', 'RECEIVED', 100000),
        tx('t2', 'p1', 'PAID', 40000),
        tx('t3', 'p2', 'PAID', 5000),
        // an archived transaction does not count
        `INSERT INTO transactions (id, person_id, occasion_id, direction, amount_minor,
           transaction_date, note, archived_at, created_at, updated_at)
         VALUES ('t4', 'p2', NULL, 'RECEIVED', 999999, '2026-12-01', NULL,
           '2026-12-03T00:00:00.000Z', 'c', 'u')`,
      ].join(';\n'),
    );

    const balances = await store.balances();

    expect(balances.get('p1')).toEqual({ balanceMinor: 60000n, status: 'positive' });
    expect(balances.get('p2')).toEqual({ balanceMinor: -5000n, status: 'negative' });
    expect(typeof balances.get('p1')!.balanceMinor).toBe('bigint');
    db.close();
  });

  it('a person with no active transactions has no balance entry', async () => {
    const db = openNodeSqliteDb();
    const store = await createLocalStore(db);
    await store.writeChange('person', 'create', 'p1', { name: 'Amal' });
    expect(await store.balances()).toEqual(new Map());
    db.close();
  });

  it('many max-size transactions stay exact through the aggregate', async () => {
    const db = openNodeSqliteDb();
    const store = await createLocalStore(db);
    await store.writeChange('person', 'create', 'p1', { name: 'Amal' });
    const rows = Array.from({ length: 100 }, (_, i) => tx(`t${i}`, 'p1', 'RECEIVED', 1000000000));
    await db.execAsync(rows.join(';\n'));

    expect((await store.balances()).get('p1')).toEqual({
      balanceMinor: 100000000000n,
      status: 'positive',
    });
    db.close();
  });
});

test('deriveTotals keeps what was received and what was paid apart', () => {
  expect(deriveTotals([])).toEqual({ receivedMinor: 0n, paidMinor: 0n });
  expect(
    deriveTotals([
      { direction: 'PAID', amountMinor: 1000 },
      { direction: 'RECEIVED', amountMinor: 700 },
      { direction: 'PAID', amountMinor: 250 },
    ]),
  ).toEqual({ receivedMinor: 700n, paidMinor: 1250n });
});
