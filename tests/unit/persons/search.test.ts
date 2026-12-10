import {
  countByStatus,
  filterPersons,
  matchesSearch,
  normalizeForSearch,
  personSearchIndex,
} from '@/features/persons/search';
import type { BalanceStatus } from '@/lib/balance';

/** T077 — relationship search, balance filter and chip counts (DA1/DA2 revised 2026-10-21). */
describe('filterPersons / countByStatus', () => {
  const item = (name: string, relationship: string | null, status: BalanceStatus) => ({
    name,
    relationship,
    status,
  });
  const items = [
    item('محمد طارق', 'صديق مقرب', 'positive'),
    item('عمر', 'ابن عم', 'negative'),
    item('خالد', null, 'settled'),
    item('أحمد', 'صديق', 'settled'),
  ];
  const names = (list: { name: string }[]) => list.map((entry) => entry.name);

  it('a precomputed search index gives the same results as filtering without one', () => {
    const index = personSearchIndex(items);
    for (const query of ['', 'صديق', 'احمد', 'عم', '  محمد ', 'none']) {
      for (const filter of ['all', 'positive', 'negative', 'settled'] as const) {
        expect(filterPersons(items, query, filter, index)).toEqual(
          filterPersons(items, query, filter),
        );
      }
    }
  });

  it('all + empty query keeps everything', () => {
    expect(filterPersons(items, '', 'all')).toHaveLength(4);
  });

  it('matches the relationship as well as the name', () => {
    expect(names(filterPersons(items, 'صديق', 'all'))).toEqual(['محمد طارق', 'أحمد']);
    expect(names(filterPersons(items, 'احمد', 'all'))).toEqual(['أحمد']);
  });

  it('filters by derived status', () => {
    expect(names(filterPersons(items, '', 'positive'))).toEqual(['محمد طارق']);
    expect(names(filterPersons(items, '', 'negative'))).toEqual(['عمر']);
    expect(names(filterPersons(items, '', 'settled'))).toEqual(['خالد', 'أحمد']);
  });

  it('search and filter combine', () => {
    expect(names(filterPersons(items, 'صديق', 'settled'))).toEqual(['أحمد']);
    expect(filterPersons(items, 'عمر', 'positive')).toEqual([]);
  });

  it('counts every status over all items', () => {
    expect(countByStatus(items)).toEqual({ all: 4, positive: 1, negative: 1, settled: 2 });
    expect(countByStatus([])).toEqual({ all: 0, positive: 0, negative: 0, settled: 0 });
  });
});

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
