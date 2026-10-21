import { formatAmount } from '@/lib/money';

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
