import { matchesSearch, normalizeForSearch } from '@/features/persons/search';

/** Client-side title search over the loaded active list (research R9); empty query keeps all, order kept. */
export function filterOccasions<T extends { title: string }>(
  items: readonly T[],
  query: string,
): T[] {
  return items.filter((item) => matchesSearch(item.title, query));
}

/**
 * Occasion Details history search: the person's name or the note contains the query, folded the
 * Arabic-aware way (case, tashkeel, hamza forms). Keeps the given order, so the sort still holds.
 */
export function filterOccasionTransactions<T extends { personName: string; note: string | null }>(
  items: readonly T[],
  query: string,
): T[] {
  const q = normalizeForSearch(query);
  if (q === '') return [...items];
  return items.filter(
    (item) =>
      normalizeForSearch(item.personName).includes(q) ||
      (item.note !== null && normalizeForSearch(item.note).includes(q)),
  );
}
