import type { BalanceStatus } from '@/lib/balance';
import { matchesSearch, normalizeForSearch } from '@/lib/search';

/** The folding lives in `lib/search` now: the store layer maintains the search columns from it. */
export { matchesSearch, normalizeForSearch };

/** The Persons List balance filter (chips + filter sheet, DA1): all, or one derived status. */
export type BalanceFilter = 'all' | BalanceStatus;

interface FilterableItem {
  name: string;
  relationship: string | null;
  status: BalanceStatus;
}

/**
 * Normalized name and relationship per item, computed once per list (as transactions' search
 * index) instead of on every keystroke.
 */
export function personSearchIndex<T extends FilterableItem>(
  items: readonly T[],
): Map<T, { name: string; relationship: string | null }> {
  return new Map(
    items.map((item) => [
      item,
      {
        name: normalizeForSearch(item.name),
        relationship: item.relationship === null ? null : normalizeForSearch(item.relationship),
      },
    ]),
  );
}

/** Name or relationship matches the query, and the derived status matches the filter. */
export function filterPersons<T extends FilterableItem>(
  items: readonly T[],
  query: string,
  filter: BalanceFilter,
  index?: Map<T, { name: string; relationship: string | null }>,
): T[] {
  const q = normalizeForSearch(query); // once per call, not once per item
  return items.filter((item) => {
    if (filter !== 'all' && item.status !== filter) return false;
    if (q === '') return true;
    const text = index?.get(item) ?? {
      name: normalizeForSearch(item.name),
      relationship: item.relationship === null ? null : normalizeForSearch(item.relationship),
    };
    return text.name.includes(q) || (text.relationship !== null && text.relationship.includes(q));
  });
}

/** Filter-sheet segment dot (005 FR-030): who owes whom — positive → `paid`, negative → `received`. */
export function statusDot(value: BalanceFilter): 'paid' | 'received' | 'neutral' | undefined {
  if (value === 'positive') return 'paid';
  if (value === 'negative') return 'received';
  return value === 'settled' ? 'neutral' : undefined;
}

/** Chip counts over all given items (not narrowed by search), from derived statuses only. */
export function countByStatus(items: readonly { status: BalanceStatus }[]) {
  const counts: Record<BalanceFilter, number> = {
    all: items.length,
    positive: 0,
    negative: 0,
    settled: 0,
  };
  for (const { status } of items) counts[status] += 1;
  return counts;
}
