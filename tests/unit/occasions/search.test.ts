import { filterOccasions } from '@/features/occasions/search';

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
