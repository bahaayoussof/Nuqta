import { formatAmount, formatCompactAmount, parseAmount } from '@/lib/money';

/** 008 T017 — compact chart values (plan Decision 2): EGP below as minor units (×100). */
describe('formatCompactAmount', () => {
  const egp = (value: number) => BigInt(value) * 100n;

  it('below 1,000 → the plain amount', () => {
    expect(formatCompactAmount(egp(750), 'en')).toBe('750');
    expect(formatCompactAmount(egp(0), 'en')).toBe('0');
  });

  it('thousands → one decimal, trailing .0 dropped, k', () => {
    expect(formatCompactAmount(egp(3200), 'en')).toBe('3.2k');
    expect(formatCompactAmount(egp(14000), 'en')).toBe('14k');
    expect(formatCompactAmount(egp(999900), 'en')).toBe('999.9k');
  });

  it('rounds half up at one decimal', () => {
    expect(formatCompactAmount(egp(3250), 'en')).toBe('3.3k');
    expect(formatCompactAmount(egp(3249), 'en')).toBe('3.2k');
  });

  it('millions → M', () => {
    expect(formatCompactAmount(egp(1500000), 'en')).toBe('1.5M');
  });

  it('a value that rounds up to 1,000k shows as 1M', () => {
    expect(formatCompactAmount(egp(999950), 'en')).toBe('1M');
  });

  it('Latin digits and the same k/M in Arabic and English', () => {
    for (const value of [750, 3200, 14000, 3250, 999900, 1500000, 0]) {
      const ar = formatCompactAmount(egp(value), 'ar');
      expect(ar).toBe(formatCompactAmount(egp(value), 'en'));
      expect(ar).toMatch(/^[0-9.,]+[kM]?$/);
    }
  });
});

/** T008 — research R9: absolute value, grouping, 0–2 fraction digits, Latin digits. */

describe('formatAmount', () => {
  it('zero is "0", the same format as any other amount (no "0.00")', () => {
    expect(formatAmount(0, 'en')).toBe('0');
    expect(formatAmount(0, 'ar')).toBe('0');
  });

  it('groups thousands', () => {
    expect(formatAmount(100000, 'en')).toBe('1,000');
  });

  it('shows up to two fraction digits without trailing zeros', () => {
    expect(formatAmount(150, 'en')).toBe('1.5');
    expect(formatAmount(105, 'en')).toBe('1.05');
    expect(formatAmount(123456, 'en')).toBe('1,234.56');
  });

  it('formats negative amounts as their absolute value', () => {
    expect(formatAmount(-120000, 'en')).toBe('1,200');
  });

  it('uses Latin digits in Arabic', () => {
    expect(formatAmount(150000, 'ar')).toMatch(/^1.500$/);
    expect(formatAmount(150000, 'ar')).not.toMatch(/[٠-٩]/);
  });
});

// --- 005 T022 -------------------------------------------------------------------------------------

/** The 004 implementation, kept here as the reference for "number output unchanged". */
function formatAmount004(amountMinor: number, language: 'ar' | 'en'): string {
  const absolute = Math.abs(amountMinor);
  const major = Math.trunc(absolute / 100);
  const minor = absolute % 100;
  const format = new Intl.NumberFormat(language, {
    numberingSystem: 'latn',
    useGrouping: true,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const whole = format.format(major);
  if (minor === 0) return whole;
  const decimal = format.formatToParts(1.5).find((part) => part.type === 'decimal')?.value ?? '.';
  return `${whole}${decimal}${String(minor).padStart(2, '0').replace(/0$/, '')}`;
}

describe('formatAmount (bigint, 005)', () => {
  it('formats beyond 2^53 exactly', () => {
    expect(formatAmount(9007199254740993n, 'en')).toBe('90,071,992,547,409.93');
    const group = new Intl.NumberFormat('ar', { numberingSystem: 'latn' })
      .formatToParts(1000)
      .find((p) => p.type === 'group')!.value;
    const decimal = new Intl.NumberFormat('ar', { numberingSystem: 'latn' })
      .formatToParts(1.5)
      .find((p) => p.type === 'decimal')!.value;
    expect(formatAmount(9007199254740993n, 'ar')).toBe(
      ['90', '071', '992', '547', '409'].join(group) + decimal + '93',
    );
  });

  it('bigint and number give the same text; negative → absolute', () => {
    expect(formatAmount(-150050n, 'en')).toBe('1,500.5');
    expect(formatAmount(0n, 'ar')).toBe('0');
  });

  it.each([0, 1, 5, 10, 99, 100, 105, 150, 99999, 100000, 123456, 1000000000, -120000, 9007199254740991])(
    'number %p output unchanged vs 004',
    (n) => {
      expect(formatAmount(n, 'en')).toBe(formatAmount004(n, 'en'));
      expect(formatAmount(n, 'ar')).toBe(formatAmount004(n, 'ar'));
    },
  );
});

describe('parseAmount (005)', () => {
  it.each([
    ['0.01', 1],
    ['1', 100],
    ['1.5', 150],
    ['10,000,000.00', 1000000000],
    ['10000000', 1000000000],
    ['1,500', 150000],
    ['1,5', 150],
    ['1,50', 150],
    ['٢٥٠', 25000],
    ['۱۲۳٫۴۵', 12345],
    ['١٬٢٣٤٫٥', 123450],
    ['  42  ', 4200],
    ['007', 700],
  ])('%p → %p piastres', (text, minor) => {
    expect(parseAmount(text)).toEqual({ ok: true, minor });
  });

  it.each([
    ['', 'required'],
    ['   ', 'required'],
    ['0', 'tooSmall'],
    ['0.00', 'tooSmall'],
    ['-5', 'tooSmall'],
    ['0.001', 'decimals'],
    ['1.234', 'decimals'],
    ['10,000,000.01', 'tooLarge'],
    ['99999999999999999999', 'tooLarge'],
    ['abc', 'invalid'],
    ['5x', 'invalid'],
    ['1.2.3', 'invalid'],
    ['1e5', 'invalid'],
    ['.', 'invalid'],
  ])('%p → %p', (text, error) => {
    expect(parseAmount(text)).toEqual({ ok: false, error });
  });

  it('never rounds', () => {
    expect(parseAmount('0.019')).toEqual({ ok: false, error: 'decimals' });
  });
});
