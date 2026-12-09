import { readFileSync } from 'fs';
import { join } from 'path';

import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import arOccasions from '@/i18n/locales/ar/occasions.json';
import enOccasions from '@/i18n/locales/en/occasions.json';
import { OCCASION_TYPES } from '@/types/occasions';

/** T012 — one type list drives the DB check, the icons and the labels (research R3). */

describe('OCCASION_TYPES', () => {
  it('uses the approved icons (R3)', () => {
    expect(occasionTypeIcon).toEqual({
      wedding: 'cake',
      engagement: 'diamond',
      marriage_contract: 'book',
      newborn: 'userHeart',
      birthday: 'gift',
      other: 'calendarMark',
    });
  });

  it('every type has an icon and a non-empty ar + en label', () => {
    for (const type of OCCASION_TYPES) {
      expect(occasionTypeIcon[type]).toBeDefined();
      expect(arOccasions.types[type].trim()).not.toBe('');
      expect(enOccasions.types[type].trim()).not.toBe('');
    }
    expect(Object.keys(occasionTypeIcon).sort()).toEqual([...OCCASION_TYPES].sort());
    expect(Object.keys(arOccasions.types).sort()).toEqual([...OCCASION_TYPES].sort());
  });

  it('equals the type list of the 0006 check constraint', () => {
    const sql = readFileSync(
      join(__dirname, '../../../supabase/migrations/0006_create_occasions.sql'),
      'utf8',
    );
    const check = /type in \(([^)]*)\)/.exec(sql)?.[1] ?? '';
    const keys = [...check.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]);
    expect(keys).toEqual([...OCCASION_TYPES]);
  });
});
