import { matchesSearch, normalizeForSearch } from '@/features/persons/search';

/** T033 — name search normalization (spec US2, research R11). */
describe('persons name search', () => {
  it('is case-insensitive', () => {
    expect(matchesSearch('Ahmed Ali', 'aHMED')).toBe(true);
  });

  it('trims the query', () => {
    expect(matchesSearch('Ahmed', '  ahm  ')).toBe(true);
  });

  it.each(['أحمد', 'إحمد', 'آحمد'])('احمد matches %s', (name) => {
    expect(matchesSearch(name, 'احمد')).toBe(true);
  });

  it('ه matches ة and ي matches ى', () => {
    expect(matchesSearch('فاطمة', 'فاطمه')).toBe(true);
    expect(matchesSearch('مصطفى', 'مصطفي')).toBe(true);
  });

  it('ignores tashkeel and tatweel on both sides', () => {
    expect(matchesSearch('مُحَمَّد', 'محمد')).toBe(true);
    expect(matchesSearch('محمد', 'مـحـمّد')).toBe(true);
  });

  it('Arabic-Indic digits match ASCII', () => {
    expect(normalizeForSearch('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
    expect(normalizeForSearch('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
    expect(matchesSearch('Ahmed 2', '٢')).toBe(true);
  });

  it('an empty query matches all', () => {
    expect(matchesSearch('أحمد', '')).toBe(true);
    expect(matchesSearch('أحمد', '   ')).toBe(true);
  });

  it('a non-matching query does not match', () => {
    expect(matchesSearch('أحمد', 'سارة')).toBe(false);
  });
});
