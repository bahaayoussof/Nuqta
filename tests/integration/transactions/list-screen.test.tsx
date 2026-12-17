// 005 T075 (US3): Transactions tab filter state — chips and sheet in sync both ways (FR-016),
// Apply / Clear, and the no-results action that restores the full list (US3 #6).
import {
  filterReducer,
  filterTransactions,
  INITIAL_FILTER_STATE,
  NO_FILTERS,
  type FilterAction,
  type FilterState,
} from '@/features/transactions/search';

const items = [
  {
    id: '1',
    direction: 'RECEIVED' as const,
    personId: 'a',
    occasionId: 'w',
    personName: 'Ali',
    occasionTitle: 'Wedding',
    note: null,
  },
  {
    id: '2',
    direction: 'PAID' as const,
    personId: 'b',
    occasionId: null,
    personName: 'Sara',
    occasionTitle: null,
    note: 'gift',
  },
  {
    id: '3',
    direction: 'RECEIVED' as const,
    personId: 'b',
    occasionId: 'w',
    personName: 'Sara',
    occasionTitle: 'Wedding',
    note: null,
  },
];

const run = (...actions: FilterAction[]) => actions.reduce(filterReducer, INITIAL_FILTER_STATE);
const visible = (s: FilterState) => filterTransactions(items, s.query, s.filters).map((t) => t.id);

test('chip → sheet: opening the sheet starts from the chip direction', () => {
  const s = run({ type: 'chip', direction: 'PAID' }, { type: 'open' });
  expect(s.draft).toEqual({ ...NO_FILTERS, direction: 'PAID' });
});

test('sheet → chip: applied direction is the selected chip; draft alone changes nothing', () => {
  const drafted = run(
    { type: 'open' },
    { type: 'draft', patch: { direction: 'RECEIVED', personId: 'b' } },
  );
  expect(drafted.filters).toEqual(NO_FILTERS);
  expect(visible(drafted)).toEqual(['1', '2', '3']);
  const applied = filterReducer(drafted, { type: 'apply' });
  expect(applied.draft).toBeNull();
  expect(applied.filters.direction).toBe('RECEIVED');
  expect(visible(applied)).toEqual(['3']);
});

test('closing the sheet discards the draft', () => {
  const s = run({ type: 'open' }, { type: 'draft', patch: { occasionId: 'w' } }, { type: 'close' });
  expect(s.filters).toEqual(NO_FILTERS);
});

test('Clear resets the draft only; Apply then clears the list filters', () => {
  const s = run({ type: 'chip', direction: 'PAID' }, { type: 'open' }, { type: 'clearDraft' });
  expect(s.draft).toEqual(NO_FILTERS);
  expect(s.filters.direction).toBe('PAID');
  expect(filterReducer(s, { type: 'apply' }).filters).toEqual(NO_FILTERS);
});

test('no results → one action clears search and filters and restores the full list', () => {
  const s = run({ type: 'query', query: 'zzz' }, { type: 'chip', direction: 'PAID' });
  expect(visible(s)).toEqual([]);
  const cleared = filterReducer(s, { type: 'clearAll' });
  expect(cleared).toEqual(INITIAL_FILTER_STATE);
  expect(visible(cleared)).toEqual(['1', '2', '3']);
});

test('search composes with filters (name, occasion, note)', () => {
  expect(visible(run({ type: 'query', query: 'wed' }))).toEqual(['1', '3']);
  expect(visible(run({ type: 'query', query: 'gift' }))).toEqual(['2']);
  expect(
    visible(run({ type: 'query', query: 'sara' }, { type: 'chip', direction: 'PAID' })),
  ).toEqual(['2']);
});
