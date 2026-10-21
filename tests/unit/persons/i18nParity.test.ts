import arCommon from '@/i18n/locales/ar/common.json';
import arPersons from '@/i18n/locales/ar/persons.json';
import enCommon from '@/i18n/locales/en/common.json';
import enPersons from '@/i18n/locales/en/persons.json';

/** T057 — `ar` and `en` carry the same keys for the Persons namespaces, none of them empty. */

function flatten(value: unknown, prefix = ''): Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return { [prefix]: value };
  }
  return Object.entries(value).reduce<Record<string, unknown>>(
    (all, [key, child]) => ({ ...all, ...flatten(child, prefix ? `${prefix}.${key}` : key) }),
    {},
  );
}

describe.each([
  ['common', arCommon, enCommon],
  ['persons', arPersons, enPersons],
])('%s.json', (_namespace, ar, en) => {
  const arFlat = flatten(ar);
  const enFlat = flatten(en);

  it('ar and en have identical key sets', () => {
    expect(Object.keys(arFlat).sort()).toEqual(Object.keys(enFlat).sort());
  });

  it('no value is empty or non-string', () => {
    for (const flat of [arFlat, enFlat]) {
      for (const [key, value] of Object.entries(flat)) {
        expect([key, typeof value === 'string' && value.trim().length > 0]).toEqual([key, true]);
      }
    }
  });
});
