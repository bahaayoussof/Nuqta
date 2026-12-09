import { monthlyTotals, summarizeCashFlow } from '@/features/home/cashFlow';

/**
 * 008 T007 — Home cash flow (research R11): net = received − paid in exact `bigint` minor units.
 * Received more → the user owes back in occasions ('userOwes'); paid more → people owe the user
 * ('owedToUser'); equal or empty → 'settled'.
 */

const received = (egp: number) => ({ direction: 'RECEIVED' as const, amountMinor: egp * 100 });
const paid = (egp: number) => ({ direction: 'PAID' as const, amountMinor: egp * 100 });

describe('summarizeCashFlow', () => {
  it('received 14,500 / paid 8,200 → net 6,300, userOwes', () => {
    expect(summarizeCashFlow([received(10000), paid(8200), received(4500)])).toEqual({
      receivedMinor: 1450000n,
      paidMinor: 820000n,
      netMinor: 630000n,
      direction: 'userOwes',
    });
  });

  it('received 2,000 / paid 5,000 → net −3,000, owedToUser', () => {
    expect(summarizeCashFlow([received(2000), paid(5000)])).toEqual({
      receivedMinor: 200000n,
      paidMinor: 500000n,
      netMinor: -300000n,
      direction: 'owedToUser',
    });
  });

  it('equal totals → 0n, settled', () => {
    expect(summarizeCashFlow([received(750), paid(500), paid(250)])).toEqual({
      receivedMinor: 75000n,
      paidMinor: 75000n,
      netMinor: 0n,
      direction: 'settled',
    });
  });

  it('empty input → all 0n, settled', () => {
    expect(summarizeCashFlow([])).toEqual({
      receivedMinor: 0n,
      paidMinor: 0n,
      netMinor: 0n,
      direction: 'settled',
    });
  });

  it('sums past Number.MAX_SAFE_INTEGER stay exact', () => {
    const big = Number.MAX_SAFE_INTEGER; // 2^53 − 1 minor units each
    const result = summarizeCashFlow([
      { direction: 'RECEIVED', amountMinor: big },
      { direction: 'RECEIVED', amountMinor: big },
      { direction: 'PAID', amountMinor: 1 },
    ]);
    expect(result.receivedMinor).toBe(BigInt(big) * 2n);
    expect(result.netMinor).toBe(BigInt(big) * 2n - 1n);
    expect(result.direction).toBe('userOwes');
  });

  it('every amount is a bigint', () => {
    const result = summarizeCashFlow([received(1), paid(2)]);
    for (const key of ['receivedMinor', 'paidMinor', 'netMinor'] as const) {
      expect(typeof result[key]).toBe('bigint');
    }
  });

  it('accepts any iterable', () => {
    const items = new Set([received(3), paid(1)]);
    expect(summarizeCashFlow(items).netMinor).toBe(200n);
  });
});

/** 008 T016 — the chart's 4 calendar months ending with today's, oldest first, by `date` text. */
describe('monthlyTotals', () => {
  const tx = (direction: 'RECEIVED' | 'PAID', egp: number, date: string) => ({
    direction,
    amountMinor: egp * 100,
    date,
  });

  it('today 2026-12-15 → Sep, Oct, Nov, Dec 2026, oldest first, with per-month sums', () => {
    const result = monthlyTotals(
      [
        tx('RECEIVED', 3200, '2026-09-01'),
        tx('PAID', 1800, '2026-09-30'),
        tx('RECEIVED', 1000, '2026-10-10'),
        tx('RECEIVED', 1000, '2026-10-11'),
        tx('PAID', 500, '2026-12-15'),
      ],
      '2026-12-15',
    );
    expect(result).toEqual([
      { year: 2026, month: 9, receivedMinor: 320000n, paidMinor: 180000n },
      { year: 2026, month: 10, receivedMinor: 200000n, paidMinor: 0n },
      { year: 2026, month: 11, receivedMinor: 0n, paidMinor: 0n },
      { year: 2026, month: 12, receivedMinor: 0n, paidMinor: 50000n },
    ]);
  });

  it('an empty input gives four zero months', () => {
    const result = monthlyTotals([], '2026-12-15');
    expect(result).toHaveLength(4);
    for (const month of result) {
      expect(month.receivedMinor).toBe(0n);
      expect(month.paidMinor).toBe(0n);
    }
  });

  it('ignores dates before the window and after the current month', () => {
    const result = monthlyTotals(
      [
        tx('RECEIVED', 100, '2026-08-31'),
        tx('PAID', 100, '2025-12-01'),
        tx('RECEIVED', 100, '2027-01-01'),
        tx('PAID', 100, '2026-12-31'),
      ],
      '2026-12-15',
    );
    const totalReceived = result.reduce((sum, m) => sum + m.receivedMinor, 0n);
    const totalPaid = result.reduce((sum, m) => sum + m.paidMinor, 0n);
    expect(totalReceived).toBe(0n);
    expect(totalPaid).toBe(10000n);
  });

  it('crosses the year boundary: today 2027-01-10 → Oct 2026 … Jan 2027', () => {
    const result = monthlyTotals([tx('RECEIVED', 50, '2026-10-05')], '2027-01-10');
    expect(result.map(({ year, month }) => [year, month])).toEqual([
      [2026, 10],
      [2026, 11],
      [2026, 12],
      [2027, 1],
    ]);
    expect(result[0].receivedMinor).toBe(5000n);
  });

  it('every sum is a bigint, exact past 2^53', () => {
    const big = Number.MAX_SAFE_INTEGER;
    const [, , , dec] = monthlyTotals(
      [
        { direction: 'RECEIVED', amountMinor: big, date: '2026-12-01' },
        { direction: 'RECEIVED', amountMinor: big, date: '2026-12-02' },
      ],
      '2026-12-15',
    );
    expect(typeof dec.paidMinor).toBe('bigint');
    expect(dec.receivedMinor).toBe(BigInt(big) * 2n);
  });
});
