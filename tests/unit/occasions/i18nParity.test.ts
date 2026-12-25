import ar from '@/i18n/locales/ar/occasions.json';
import en from '@/i18n/locales/en/occasions.json';

/**
 * T012 — `ar` and `en` carry the same `occasions` keys, none empty. Plural keys are compared by
 * their base key: Arabic has six plural forms, English fewer (CLDR rules).
 */

function flatten(value: unknown, prefix = ''): Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return { [prefix]: value };
  }
  return Object.entries(value).reduce<Record<string, unknown>>(
    (all, [key, child]) => ({ ...all, ...flatten(child, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const baseKeys = (flat: Record<string, unknown>) =>
  [...new Set(Object.keys(flat).map((key) => key.replace(PLURAL_SUFFIX, '')))].sort();

const arFlat = flatten(ar);
const enFlat = flatten(en);

describe('occasions.json', () => {
  it('ar and en have identical key sets (plural forms per language)', () => {
    expect(baseKeys(arFlat)).toEqual(baseKeys(enFlat));
  });

  // 005 T051 (P9): no i18next plural keys and no `count`; the forms are chosen by `countForm`.
  it('transaction counts by countForm with {{n}}, no plural keys', () => {
    for (const flat of [arFlat, enFlat]) {
      expect(Object.keys(flat).filter((key) => PLURAL_SUFFIX.test(key))).toEqual([]);
      expect(flat['row.transactions.one']).toBeTruthy();
      expect(flat['row.transactions.two']).toBeTruthy();
      expect(flat['row.transactions.few']).toMatch(/{{n}}/);
      expect(flat['row.transactions.many']).toMatch(/{{n}}/);
      expect(Object.values(flat).some((v) => /{{\s*count\s*}}/.test(String(v)))).toBe(false);
    }
  });

  it('no value is empty or non-string', () => {
    for (const flat of [arFlat, enFlat]) {
      for (const [key, value] of Object.entries(flat)) {
        expect([key, typeof value === 'string' && value.trim().length > 0]).toEqual([key, true]);
      }
    }
  });
});
