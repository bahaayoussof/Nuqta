import { normalizeForSearch } from '@/features/persons/search';
import type { Direction } from '@/types/transactions';

/** Direction chips + filter sheet (FR-016): all, or one direction. */
export type DirectionFilter = 'all' | Direction;

export interface TransactionFilters {
  direction: DirectionFilter;
  personId: string | null;
  occasionId: string | null;
}

export const NO_FILTERS: TransactionFilters = {
  direction: 'all',
  personId: null,
  occasionId: null,
};

interface SearchableItem {
  direction: Direction;
  personId: string;
  occasionId: string | null;
  personName: string;
  occasionTitle: string | null;
  note: string | null;
}

/** Normalized search text per item, computed once per list (research R13). */
export function searchIndex<T extends SearchableItem>(items: readonly T[]): Map<T, string> {
  return new Map(
    items.map((t) => [
      t,
      [t.personName, t.occasionTitle ?? '', t.note ?? ''].map(normalizeForSearch).join('\u0000'),
    ]),
  );
}

/** Search (person name, occasion title, note — Arabic-aware) composed with every filter. */
export function filterTransactions<T extends SearchableItem>(
  items: readonly T[],
  query: string,
  filters: TransactionFilters,
  index: Map<T, string> = searchIndex(items),
): T[] {
  const q = normalizeForSearch(query);
  return items.filter(
    (t) =>
      (filters.direction === 'all' || t.direction === filters.direction) &&
      (filters.personId === null || t.personId === filters.personId) &&
      (filters.occasionId === null || t.occasionId === filters.occasionId) &&
      (q === '' || (index.get(t) ?? '').includes(q)),
  );
}

/**
 * Transactions tab filter state (FR-016): one applied filter shared by chips and sheet; the sheet
 * edits a draft (`null` = closed) that only Apply commits.
 */
export interface FilterState {
  query: string;
  filters: TransactionFilters;
  draft: TransactionFilters | null;
}

export type FilterAction =
  | { type: 'query'; query: string }
  | { type: 'chip'; direction: DirectionFilter }
  | { type: 'open' }
  | { type: 'draft'; patch: Partial<TransactionFilters> }
  | { type: 'apply' }
  | { type: 'clearDraft' }
  | { type: 'close' }
  | { type: 'clearAll' };

export const INITIAL_FILTER_STATE: FilterState = { query: '', filters: NO_FILTERS, draft: null };

export function filterReducer(state: FilterState, action: FilterAction): FilterState {
  switch (action.type) {
    case 'query':
      return { ...state, query: action.query };
    case 'chip':
      return { ...state, filters: { ...state.filters, direction: action.direction } };
    case 'open':
      return { ...state, draft: state.filters };
    case 'draft':
      return state.draft ? { ...state, draft: { ...state.draft, ...action.patch } } : state;
    case 'apply':
      return state.draft ? { ...state, filters: state.draft, draft: null } : state;
    case 'clearDraft':
      return state.draft ? { ...state, draft: NO_FILTERS } : state;
    case 'close':
      return { ...state, draft: null };
    case 'clearAll':
      return INITIAL_FILTER_STATE;
  }
}

/** Chip counts over all given items (persons precedent: not narrowed by search). */
export function countByDirection(items: readonly { direction: Direction }[]) {
  const counts: Record<DirectionFilter, number> = { all: items.length, RECEIVED: 0, PAID: 0 };
  for (const { direction } of items) counts[direction] += 1;
  return counts;
}
