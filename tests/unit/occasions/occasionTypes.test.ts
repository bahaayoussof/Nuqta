import arOccasions from '@/i18n/locales/ar/occasions.json';
import enOccasions from '@/i18n/locales/en/occasions.json';
import { OCCASION_TYPES } from '@/types/occasions';

/** No screen shows a type (Zaki, Jan 1); the DB check and the sheet's type column still use them. */

describe('OCCASION_TYPES', () => {
  it('every stored type has a non-empty ar + en label for the sheet', () => {
    for (const type of OCCASION_TYPES) {
      expect(arOccasions.types[type].trim()).not.toBe('');
      expect(enOccasions.types[type].trim()).not.toBe('');
    }
    expect(Object.keys(arOccasions.types).sort()).toEqual([...OCCASION_TYPES].sort());
  });
});
