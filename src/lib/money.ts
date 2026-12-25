/** Minor units per major unit. ponytail: fixed at 100 (EGP piasters); per-currency when multi-currency exists (ADR-013). */
const MINOR_PER_MAJOR = 100n;

/** Largest amount of one transaction, in minor units (10,000,000 EGP — spec FR-002). */
const MAX_AMOUNT_MINOR = 1_000_000_000;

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
 * by the badge label and color), grouping, Latin digits in both languages (as in DESIGN.md's
 * `1,000 ج.م`), and piasters as two digits when there are any: `100.50`, `100` (Zaki, Dec 25). Number only — the currency label is a separate, smaller text.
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
  return `${whole}${decimal}${minor.toString().padStart(2, '0')}`;
}

/**
 * Formats a typed/pre-filled decimal amount string with thousands commas while preserving `.` and
 * decimals. Zeros in front of the number are dropped: `002,571` is `2,571`, `0` and `0.5` stay.
 */
export function formatAmountInput(text: string): string {
  const typed = text.replace(/,/g, '');
  if (!/^\d*(?:\.\d*)?$/.test(typed)) return text;
  const clean = typed.replace(/^0+(?=\d)/, '');
  const dot = clean.indexOf('.');
  if (dot === -1) return clean.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const intPart = clean.slice(0, dot).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${intPart}.${clean.slice(dot + 1)}`;
}

/**
 * The amount field's next value as the user types (review finding 4, 2026-12-12). The grouping
 * commas are the field's own, so a comma the user types is a decimal point: some keyboards' decimal
 * key types `,` (or `٫`), and stripping it turned "12,5" into 125. A pasted "12,5" (a comma and one
 * or two digits at the end) is read the same way. Deleting never turns a grouping comma into one.
 */
export function amountInputChange(previous: string, next: string): string {
  let text = next.replace(/٫/g, '.');
  if (text.length >= previous.length && !text.includes('.')) {
    let i = 0;
    while (i < previous.length && previous[i] === text[i]) i++;
    const typedComma =
      text.length === previous.length + 1 &&
      text[i] === ',' &&
      text.slice(i + 1) === previous.slice(i);
    if (typedComma) {
      text = `${text.slice(0, i)}.${text.slice(i + 1)}`;
    } else if (text.length > previous.length + 1 && /,\d{1,2}$/.test(text)) {
      const last = text.lastIndexOf(',');
      text = `${text.slice(0, last)}.${text.slice(last + 1)}`;
    }
  }
  return formatAmountInput(text);
}

/**
 * One edit of the amount field, at the caret: the field's next text and where its caret goes. The
 * field rewrites what was typed (commas, zeros in front), and the caret keeps the same digits after
 * it, so an edit in the middle goes on in the middle.
 *
 * Deleting a grouping comma deletes the digit before it: the comma alone would come straight back,
 * and the press would do nothing (phone report, Dec 25).
 *
 * `caretBefore` is the end of the selection in `previous`. It only decides between equal digits in
 * a row, where the two texts alone don't say which of them was typed or deleted.
 */
export function amountEdit(
  previous: string,
  next: string,
  caretBefore = previous.length,
): { text: string; caret: number } {
  const shorter = Math.min(previous.length, next.length);
  let start = 0;
  while (start < shorter && previous[start] === next[start]) start++;
  let end = 0;
  while (end < shorter && previous[previous.length - 1 - end] === next[next.length - 1 - end])
    end++;
  const grown = next.length - previous.length;
  const first = next.length - end;
  const last = Math.max(first, start + Math.max(grown, 0));
  let caret = Math.min(Math.max(caretBefore + grown, first), last);
  let edited = next;
  if (
    grown === -1 &&
    previous[caret] === ',' &&
    next === previous.slice(0, caret) + previous.slice(caret + 1)
  ) {
    edited = next.slice(0, caret - 1) + next.slice(caret);
    caret -= 1;
  }

  const text = amountInputChange(previous, edited);
  let after = edited.slice(caret).replace(/,/g, '').length;
  let at = text.length;
  while (after > 0 && at > 0) {
    at--;
    if (text[at] !== ',') after--;
  }
  // Beside a comma the caret is before it, right after the digit.
  return { text, caret: text[at - 1] === ',' ? at - 1 : at };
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
