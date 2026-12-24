import { BAR_AREA, columnHeight } from '@/features/home/MonthlyBars';

describe('MonthlyBars columnHeight', () => {
  it('is proportional to received + paid, scaled to the tallest month', () => {
    const months = [
      { received: 320000n, paid: 180000n }, // 5,000
      { received: 200000n, paid: 270000n }, // 4,700
      { received: 650000n, paid: 220000n }, // 8,700 (tallest)
      { received: 0n, paid: 435000n }, // 4,350, one series empty
    ];
    const totals = months.map((m) => m.received + m.paid);
    const max = totals.reduce((a, b) => (b > a ? b : a), 0n);
    const heights = totals.map((t) => columnHeight(t, max));

    expect(heights[2]).toBe(BAR_AREA);
    totals.forEach((t, i) => {
      expect(heights[i]).toBeCloseTo((Number(t) / Number(max)) * BAR_AREA, 0);
    });
    expect(heights[3]).toBeCloseTo(BAR_AREA / 2, 0);
  });

  it('is zero for an empty month or an empty range', () => {
    expect(columnHeight(0n, 100n)).toBe(0);
    expect(columnHeight(0n, 0n)).toBe(0);
  });
});
