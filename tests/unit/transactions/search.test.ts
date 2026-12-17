import {
  countByDirection,
  filterTransactions,
  NO_FILTERS,
  searchIndex,
} from '@/features/transactions/search';
import type { Direction } from '@/types/transactions';

/** 005 T036 — search + filters (FR-015, FR-016). */

const item = (
  id: string,
  personName: string,
  direction: Direction,
  occasionTitle: string | null = null,
  note: string | null = null,
  personId = `p-${personName}`,
  occasionId: string | null = occasionTitle ? `o-${occasionTitle}` : null,
) => ({ id, personName, direction, occasionTitle, note, personId, occasionId });

const items = [
  item('1', 'أحمد سمير', 'RECEIVED', 'فرح إسلام'),
  item('2', 'سارة', 'PAID', 'عيد ميلاد مريم', 'هدية'),
  item('3', 'محمد طارق', 'RECEIVED', null, 'نقطة الفرح'),
  item('4', 'Omar', 'PAID'),
];
const ids = (list: { id: string }[]) => list.map((t) => t.id);

test('matches person name (Arabic-aware), occasion title and note', () => {
  expect(ids(filterTransactions(items, 'احمد', NO_FILTERS))).toEqual(['1']);
  expect(ids(filterTransactions(items, 'مريم', NO_FILTERS))).toEqual(['2']);
  expect(ids(filterTransactions(items, 'هديه', NO_FILTERS))).toEqual(['2']);
  expect(ids(filterTransactions(items, 'الفرح', NO_FILTERS))).toEqual(['3']);
  expect(ids(filterTransactions(items, 'omar', NO_FILTERS))).toEqual(['4']);
});

test('direction / person / occasion filters compose with search; clearing restores all', () => {
  expect(ids(filterTransactions(items, '', { ...NO_FILTERS, direction: 'RECEIVED' }))).toEqual([
    '1',
    '3',
  ]);
  expect(ids(filterTransactions(items, 'فرح', { ...NO_FILTERS, direction: 'RECEIVED' }))).toEqual([
    '1',
    '3',
  ]);
  expect(ids(filterTransactions(items, 'فرح', { ...NO_FILTERS, direction: 'PAID' }))).toEqual([]);
  expect(ids(filterTransactions(items, '', { ...NO_FILTERS, personId: 'p-سارة' }))).toEqual(['2']);
  expect(ids(filterTransactions(items, '', { ...NO_FILTERS, occasionId: 'o-فرح إسلام' }))).toEqual([
    '1',
  ]);
  expect(ids(filterTransactions(items, '', NO_FILTERS))).toEqual(['1', '2', '3', '4']);
});

test('chip counts by direction over all items', () => {
  expect(countByDirection(items)).toEqual({ all: 4, RECEIVED: 2, PAID: 2 });
});

test('2 000-row search smoke completes well under 1 s (indicator only; device proof D5)', () => {
  const big = Array.from({ length: 2000 }, (_, i) =>
    item(String(i), `شخص ${i}`, i % 2 ? 'PAID' : 'RECEIVED', `مناسبة ${i % 50}`, `ملاحظة ${i}`),
  );
  const index = searchIndex(big);
  const start = performance.now();
  for (const q of ['شخص 1', 'مناسبة', 'ملاحظة 199', 'لا شيء']) {
    filterTransactions(big, q, { ...NO_FILTERS, direction: 'PAID' }, index);
  }
  expect(performance.now() - start).toBeLessThan(1000);
});
