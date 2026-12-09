/** Minor units per major unit. ponytail: fixed at 100 (EGP piasters); per-currency when multi-currency exists (ADR-013). */
const MINOR_PER_MAJOR = 100n;

/** Largest amount of one transaction, in minor units (10,000,000 EGP — spec FR-002). */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

// Built once per language: a new Intl.NumberFormat per row cost seconds for 2 000 rows on Hermes
// (device D5, same as the SC-002 collator fix).
const separatorCache = new Map<'ar' | 'en', { group: string; decimal: string }>();
const numberFormatCache = new Map<'ar' | 'en', Intl.NumberFormat>();

function numberFormat(language: 'ar' | 'en'): Intl.NumberFormat {
  let cached = numberFormatCache.get(language);
  if (!cached) {
    cached = new Intl.NumberFormat(language, { numberingSystem: 'latn', useGrouping: true });
    numberFormatCache.set(language, cached);
  }
  return cached;
}

/** Formats an integer or finite number using the app's cached Latin-digit locale formatter. */
export function formatNumber(value: number, language: 'ar' | 'en'): string {
  return numberFormat(language).format(value);
}

function separators(language: 'ar' | 'en') {
  let cached = separatorCache.get(language);
  if (!cached) {
    const format = numberFormat(language);
    const part = (n: number, type: 'group' | 'decimal') =>
      format.formatToParts(n).find((p) => p.type === type)?.value;
    cached = { group: part(1000, 'group') ?? ',', decimal: part(1.5, 'decimal') ?? '.' };
    separatorCache.set(language, cached);
  }
  return cached;
}

/**
 * Display string for an amount in minor units (research R9): absolute value (the sign is carried
 * by the badge label and color), grouping, 0–2 fraction digits, Latin digits in both languages
 * (as in DESIGN.md's `1,000 ج.م`). Number only — the currency label is a separate, smaller text.
 * 005: a `bigint` balance is formatted exactly (no `Number` conversion, no float): the integer part
 * is grouped from its decimal digits with the locale's separators.
 */
export function formatAmount(amountMinor: number | bigint, language: 'ar' | 'en'): string {
  const value = BigInt(amountMinor);
  const absolute = value < 0n ? -value : value;
  const major = (absolute / MINOR_PER_MAJOR).toString();
  const minor = absolute % MINOR_PER_MAJOR;
  const { group, decimal } = separators(language);
  const whole = major.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  if (minor === 0n) {
    return whole;
  }
  return `${whole}${decimal}${minor.toString().padStart(2, '0').replace(/0$/, '')}`;
}

const THOUSAND_MINOR = 1_000n * MINOR_PER_MAJOR;
const MILLION_MINOR = 1_000_000n * MINOR_PER_MAJOR;

/**
 * Short chart value (008, plan Decision 2): below 1,000 → `formatAmount`; then thousands (`k`) or
 * millions (`M`) with one decimal, half up, trailing `.0` dropped. Integer `bigint` math only.
 * Latin digits and the same suffixes in both languages; absolute value.
 */
export function formatCompactAmount(amountMinor: bigint, language: 'ar' | 'en'): string {
  const absolute = amountMinor < 0n ? -amountMinor : amountMinor;
  if (absolute < THOUSAND_MINOR) return formatAmount(absolute, language);
  const scaled = (unit: bigint) => (absolute * 10n + unit / 2n) / unit; // tenths, half up
  let unit = absolute < MILLION_MINOR ? THOUSAND_MINOR : MILLION_MINOR;
  let tenths = scaled(unit);
  // 999,950 rounds to 1000.0k: show it as 1M instead.
  if (unit === THOUSAND_MINOR && tenths >= 10_000n) {
    unit = MILLION_MINOR;
    tenths = scaled(unit);
  }
  const whole = formatAmount((tenths / 10n) * MINOR_PER_MAJOR, language);
  const fraction = tenths % 10n;
  const suffix = unit === THOUSAND_MINOR ? 'k' : 'M';
  return fraction === 0n
    ? `${whole}${suffix}`
    : `${whole}${separators(language).decimal}${fraction}${suffix}`;
}

export type AmountError = 'required' | 'invalid' | 'tooSmall' | 'tooLarge' | 'decimals';
export type ParsedAmount = { ok: true; minor: number } | { ok: false; error: AmountError };

const toLatinDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/**
 * Typed amount → minor units (data-model §3, research R9), on strings only — never a float, never
 * rounded. Arabic-Indic / Persian digits are normalized; `.` and `٫` are decimal separators, `٬`
 * groups, and `,` is the decimal separator only when it is the last separator with ≤ 2 digits
 * after it (`1,5`), otherwise grouping (`1,500`).
 */
export function parseAmount(text: string): ParsedAmount {
  let s = toLatinDigits(text.trim()).replace(/٫/g, '.').replace(/٬/g, ',');
  if (s === '') return { ok: false, error: 'required' };
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);

  if (s.includes('.')) {
    s = s.replace(/,/g, '');
  } else {
    const last = s.lastIndexOf(',');
    const decimalComma = last !== -1 && /^\d{1,2}$/.test(s.slice(last + 1));
    s = decimalComma
      ? `${s.slice(0, last).replace(/,/g, '')}.${s.slice(last + 1)}`
      : s.replace(/,/g, '');
  }

  const match = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (!match) return { ok: false, error: 'invalid' };
  const [, majorText, fraction = ''] = match;
  if (fraction.length > 2) return { ok: false, error: 'decimals' };
  const major = majorText.replace(/^0+(?=\d)/, '');
  if (negative) return { ok: false, error: 'tooSmall' };
  if (major.length > 8) return { ok: false, error: 'tooLarge' }; // > 99,999,999 EGP
  const minor = Number(major) * 100 + Number(fraction.padEnd(2, '0'));
  if (minor < 1) return { ok: false, error: 'tooSmall' };
  if (minor > MAX_AMOUNT_MINOR) return { ok: false, error: 'tooLarge' };
  return { ok: true, minor };
}
