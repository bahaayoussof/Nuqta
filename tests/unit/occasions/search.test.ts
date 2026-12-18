import { filterOccasions, filterOccasionTransactions } from '@/features/occasions/search';

/** T013 — title-only search with the Persons Arabic folding (research R9). */
describe('filterOccasions', () => {
  const items = [
    { id: '1', title: 'فرح إسلام' },
    { id: '2', title: 'سبوع ندى' },
    { id: '3', title: 'Karim Engagement' },
    { id: '4', title: 'عيد ميلاد إسلام' },
  ];
  const ids = (list: { id: string }[]) => list.map((item) => item.id);

  it('empty query keeps everything in order', () => {
    expect(ids(filterOccasions(items, ''))).toEqual(['1', '2', '3', '4']);
    expect(ids(filterOccasions(items, '   '))).toEqual(['1', '2', '3', '4']);
  });

  it('folds Arabic letters: اسلام finds إسلام, order preserved', () => {
    expect(ids(filterOccasions(items, 'اسلام'))).toEqual(['1', '4']);
  });

  it('is case- and space-insensitive', () => {
    expect(ids(filterOccasions(items, '  karim ENG '))).toEqual(['3']);
  });

  it('no match → []', () => {
    expect(filterOccasions(items, 'خطوبة')).toEqual([]);
  });
});

/** Occasion Details history search (owner, 2026-12-18): person name or note, sort order kept. */
describe('filterOccasionTransactions', () => {
  const items = [
    { id: '1', personName: 'أحمد سامي', note: null },
    { id: '2', personName: 'Mona', note: 'نقطة الفرح' },
    { id: '3', personName: 'سارة', note: 'Gift from Ahmed' },
    { id: '4', personName: 'كريم', note: 'مُبارك' },
  ];
  const ids = (list: { id: string }[]) => list.map((item) => item.id);

  it('empty query keeps everything in the given order', () => {
    expect(ids(filterOccasionTransactions(items, ''))).toEqual(['1', '2', '3', '4']);
    expect(ids(filterOccasionTransactions([...items].reverse(), ' '))).toEqual([
      '4',
      '3',
      '2',
      '1',
    ]);
  });

  it('matches the person name or the note, case-insensitive, in the given order', () => {
    expect(ids(filterOccasionTransactions(items, 'احمد'))).toEqual(['1']);
    expect(ids(filterOccasionTransactions(items, 'AHMED'))).toEqual(['3']);
    expect(ids(filterOccasionTransactions(items, 'mona'))).toEqual(['2']);
    expect(ids(filterOccasionTransactions(items, 'الفرح'))).toEqual(['2']);
    expect(ids(filterOccasionTransactions([...items].reverse(), 'a'))).toEqual(['3', '2']);
  });

  it('ignores diacritics: مبارك finds مُبارك', () => {
    expect(ids(filterOccasionTransactions(items, 'مبارك'))).toEqual(['4']);
  });

  it('does not search the occasion title; no match → []', () => {
    expect(filterOccasionTransactions(items, 'خطوبة')).toEqual([]);
  });
});
