import { type BalanceInput, deriveBalance } from '@/lib/balance';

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
