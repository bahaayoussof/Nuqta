import { amountEdit, amountInputChange, formatAmount, parseAmount } from '@/lib/money';

/** T008 — research R9: absolute value, grouping, none or two fraction digits, Latin digits. */

describe('formatAmount', () => {
  it('zero is "0", the same format as any other amount (no "0.00")', () => {
    expect(formatAmount(0, 'en')).toBe('0');
    expect(formatAmount(0, 'ar')).toBe('0');
  });

  it('groups thousands', () => {
    expect(formatAmount(100000, 'en')).toBe('1,000');
  });

  // Zaki, Dec 25: 100.50 was shown as 100.5.
  it('shows piasters as two digits, and none for a whole amount', () => {
    expect(formatAmount(150, 'en')).toBe('1.50');
    expect(formatAmount(10050, 'ar')).toMatch(/^100.50$/);
    expect(formatAmount(30025000, 'en')).toBe('300,250');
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
  return `${whole}${decimal}${String(minor).padStart(2, '0')}`;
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
    expect(formatAmount(-150050n, 'en')).toBe('1,500.50');
    expect(formatAmount(0n, 'ar')).toBe('0');
  });

  it.each([
    0, 1, 5, 10, 99, 100, 105, 150, 99999, 100000, 123456, 1000000000, -120000, 9007199254740991,
  ])('number %p output unchanged vs 004', (n) => {
    expect(formatAmount(n, 'en')).toBe(formatAmount004(n, 'en'));
    expect(formatAmount(n, 'ar')).toBe(formatAmount004(n, 'ar'));
  });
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

// Review finding 4 (2026-12-12): a comma the user types is a decimal point, never dropped.
describe('amountInputChange', () => {
  /** Types `keys` one at a time into an empty field, as the form does. */
  const type = (keys: string, start = '') =>
    [...keys].reduce((value, key) => amountInputChange(value, value + key), start);

  test('digits are grouped with commas as they are typed', () => {
    expect(type('1234567')).toBe('1,234,567');
  });

  test.each([
    ['12,5', '12.5'],
    ['12٫5', '12.5'],
    ['1234,75', '1,234.75'],
    ['12.5', '12.5'],
  ])('typing %s keeps the decimal: %s', (keys, shown) => {
    expect(type(keys)).toBe(shown);
    const parsed = parseAmount(shown);
    expect(parsed.ok && parsed.minor).toBe(Math.round(Number(shown.replace(/,/g, '')) * 100));
  });

  test('a pasted "12,5" is twelve and a half; a pasted "1,234" is a thousands group', () => {
    expect(amountInputChange('', '12,5')).toBe('12.5');
    expect(amountInputChange('', '1,234')).toBe('1,234');
  });

  test('deleting back from "1,234" never makes a grouping comma a decimal point', () => {
    expect(amountInputChange('1,234', '1,23')).toBe('123');
  });

  test('a comma typed after the decimal point is dropped', () => {
    expect(type(',', '12.5')).toBe('12.5');
  });
});

/** A text with its caret drawn as `|`. */
const at = (marked: string) => ({ text: marked.replace('|', ''), caret: marked.indexOf('|') });

describe('amountEdit: an edit at the caret', () => {
  /** What the keyboard does to the text at the caret, then what the field makes of it. */
  const press = (from: string, key: string) => {
    const { text, caret } = at(from);
    const typed =
      key === '⌫'
        ? text.slice(0, caret - 1) + text.slice(caret)
        : text.slice(0, caret) + key + text.slice(caret);
    const next = amountEdit(text, typed, caret);
    return `${next.text.slice(0, next.caret)}|${next.text.slice(next.caret)}`;
  };
  const presses = (from: string, keys: string) => [...keys].reduce(press, from);

  // Phone report, Dec 25: the first delete did nothing, the second left 002,571.
  test('a delete right after a comma deletes the digit before it, and no zeros stay in front', () => {
    expect(press('3,|002,571', '⌫')).toBe('|2,571');
    expect(press('3,002,|571', '⌫')).toBe('300|,571');
    expect(press('12,|345', '⌫')).toBe('1|,345');
  });

  test.each([
    ['3|,002,571', '⌫', '|2,571'],
    ['300,2|50', '⌫', '30,0|50'],
    ['1,234|', '⌫', '123|'],
    ['5|', '⌫', '|'],
    ['300,2|50', '7', '3,002,7|50'],
    ['123|,567', '4', '1,234|,567'],
    ['1,235|', '5', '12,355|'],
    ['1,3|33', '3', '13,3|33'],
    ['1,33|3', '⌫', '13|3'],
    ['|500', '1', '1|,500'],
  ])('%s and %s is %s', (from, key, to) => {
    expect(press(from, key)).toBe(to);
  });

  test('several presses in a row stay at their place', () => {
    expect(presses('3,002,5|71', '⌫⌫⌫')).toBe('3,0|71');
    expect(presses('300|,250', '12')).toBe('30,012|,250');
  });

  test('zeros: 0, 0.5 and a point typed after 0 stay', () => {
    expect(presses('|', '0')).toBe('0|');
    expect(presses('|', '00')).toBe('0|');
    expect(presses('|', '05')).toBe('5|');
    expect(presses('|', '0.5')).toBe('0.5|');
    expect(presses('|', '0.05')).toBe('0.05|');
    expect(press('10|.50', '⌫')).toBe('1|.50');
    expect(press('1|0.50', '⌫')).toBe('|0.50');
  });

  test('the decimal comma still works, at the end and in the middle', () => {
    expect(presses('|', '1234,75')).toBe('1,234.75|');
    expect(press('12|5', ',')).toBe('12.|5');
    expect(press('12.5|', ',')).toBe('12.5|');
  });

  test('a selection typed over, and one deleted', () => {
    expect(amountEdit('3,002,571', '3,9571', 5)).toEqual(at('39|,571'));
    expect(amountEdit('3,002,571', '71', 7)).toEqual(at('|71'));
  });
});
