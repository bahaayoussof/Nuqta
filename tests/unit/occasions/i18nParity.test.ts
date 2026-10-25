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

  it('plural forms: ar all six, en one/other, both the explicit zero label', () => {
    const forms = (flat: Record<string, unknown>) =>
      Object.keys(flat)
        .filter((key) => key.startsWith('row.transactions_'))
        .map((key) => key.replace('row.transactions_', ''))
        .sort();
    expect(forms(arFlat)).toEqual(['few', 'many', 'one', 'other', 'two', 'zero']);
    expect(forms(enFlat)).toEqual(['one', 'other', 'zero']);
  });

  it('no value is empty or non-string', () => {
    for (const flat of [arFlat, enFlat]) {
      for (const [key, value] of Object.entries(flat)) {
        expect([key, typeof value === 'string' && value.trim().length > 0]).toEqual([key, true]);
      }
    }
  });
});
