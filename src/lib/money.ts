/** Minor units per major unit. ponytail: fixed at 100 (EGP piasters); per-currency when multi-currency exists (ADR-013). */
const MINOR_PER_MAJOR = 100;

/**
 * Display string for an amount in minor units (research R9): absolute value (the sign is carried
 * by the badge label and color), grouping, 0–2 fraction digits, Latin digits in both languages
 * (as in DESIGN.md's `1,000 ج.م`). Number only — the currency label is a separate, smaller text.
 */
export function formatAmount(amountMinor: number, language: 'ar' | 'en'): string {
  const absolute = Math.abs(amountMinor);
  const major = Math.trunc(absolute / MINOR_PER_MAJOR);
  const minor = absolute % MINOR_PER_MAJOR;
  const format = new Intl.NumberFormat(language, {
    numberingSystem: 'latn',
    useGrouping: true,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  // Integer part and fraction are built separately so no float arithmetic touches the amount.
  const whole = format.format(major);
  if (minor === 0) {
    return whole;
  }
  const decimal = format.formatToParts(1.5).find((part) => part.type === 'decimal')?.value ?? '.';
  return `${whole}${decimal}${String(minor).padStart(2, '0').replace(/0$/, '')}`;
}
