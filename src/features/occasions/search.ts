import { matchesSearch } from '@/features/persons/search';

/** Client-side title search over the loaded active list (research R9); empty query keeps all, order kept. */
export function filterOccasions<T extends { title: string }>(
  items: readonly T[],
  query: string,
): T[] {
  return items.filter((item) => matchesSearch(item.title, query));
}
