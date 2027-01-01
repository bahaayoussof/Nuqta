import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo } from 'react';

import {
  invalidateTransactionNames,
  LOCAL_READ,
  occasionHistoryQueryOptions,
  occasionSummaryQueryOptions,
} from '@/features/transactions/queries';
import { useTapLock } from '@/hooks/useTapLock';
import { todayIso } from '@/lib/dates';
import { type HistoryOrder, LIST_PAGE_SIZE } from '@/services/db/localStore';
import * as occasionsRepository from '@/services/occasions/occasionsRepository';
import type { Occasion, OccasionInput } from '@/types/occasions';

interface OccasionsPageParams {
  query: string;
  /** `YYYY-MM-DD`; part of the key, so the occasion on top is chosen again on a new day. */
  today?: string;
}

/** TanStack Query keys for occasions. Every occasions mutation invalidates `all` (persons untouched). */
export const occasionsKeys = {
  all: ['occasions'] as const,
  list: ['occasions', 'list'] as const,
  /** Every Occasions tab page, whatever the search. */
  pages: ['occasions', 'page'] as const,
  page: (params: OccasionsPageParams) => ['occasions', 'page', params] as const,
  count: ['occasions', 'count'] as const,
  detail: (id: string) => ['occasions', 'detail', id] as const,
};

export const occasionsMutationKeys = {
  save: ['occasions', 'save'] as const,
  archive: ['occasions', 'archive'] as const,
};

// 004: reads and writes hit the local store, so TanStack's online detection never pauses them.
export const occasionsListQueryOptions = queryOptions({
  queryKey: occasionsKeys.list,
  // Repository order (newest date first, undated last) is kept as is.
  queryFn: () => occasionsRepository.listActiveOccasions(),
  // Failures surface at once; retrying is the user's explicit action.
  ...LOCAL_READ,
});

export const occasionDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: occasionsKeys.detail(id),
    queryFn: () => occasionsRepository.getOccasion(id),
    ...LOCAL_READ,
  });

/**
 * The Occasions tab page: SQL-paged occasions for one title search, newest date first, undated
 * last, each with its transaction count and total. The next offset comes from the matching total,
 * so a full last page costs no empty fetch. Without a search the first page also brings the
 * occasion shown on top, so the two are always read together.
 */
export const occasionsPageQueryOptions = (params: OccasionsPageParams) =>
  infiniteQueryOptions({
    queryKey: occasionsKeys.page(params),
    queryFn: async ({ pageParam }) => {
      const onTop = pageParam === 0 && params.query.trim() === '';
      const [page, featured] = await Promise.all([
        occasionsRepository.listOccasionsPage({ query: params.query, offset: pageParam }),
        onTop ? occasionsRepository.featuredOccasion(params.today ?? todayIso()) : null,
      ]);
      return { ...page, featured };
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.length * LIST_PAGE_SIZE;
      return loaded < lastPage.total ? loaded : undefined;
    },
    // A new search or filter keeps the rows (and the chips) on screen until its first page
    // lands, instead of a spinner on every keystroke or chip tap.
    placeholderData: keepPreviousData,
    ...LOCAL_READ,
  });

/** How many active occasions exist at all (the tab empty state, not narrowed by search). */
export const occasionsCountQueryOptions = queryOptions({
  queryKey: occasionsKeys.count,
  queryFn: () => occasionsRepository.countActiveOccasions(),
  ...LOCAL_READ,
});

export type OccasionsErrorKey = 'errors.generic' | 'errors.notFound' | 'errors.storageFull';

/** Maps a failed occasions call to its `occasions`-namespace copy (contracts/occasions-service.md). */
export function occasionsErrorKey(error: unknown): OccasionsErrorKey {
  const category =
    error instanceof occasionsRepository.OccasionsRepositoryError ? error.category : null;
  if (category === 'not_found') return 'errors.notFound';
  if (category === 'storage_full') return 'errors.storageFull';
  return 'errors.generic';
}

/** Saved locally: refresh every occasions query. */
function afterLocalWrite(queryClient: QueryClient) {
  void invalidateTransactionNames(queryClient); // 005: titles in rows and details
  return queryClient.invalidateQueries({ queryKey: occasionsKeys.all });
}

export interface SaveOccasionVariables {
  id?: string;
  input: OccasionInput;
}

/** Create (no `id`) or update. Invalidates every occasions query so all screens show the change (FR-017). */
export function saveOccasionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: occasionsMutationKeys.save,
    mutationFn: ({ id, input }: SaveOccasionVariables) =>
      id
        ? occasionsRepository.updateOccasion(id, input)
        : occasionsRepository.createOccasion(input),
    onSuccess: () => {
      // Not returned: the screen closes without waiting for every list to read again.
      void afterLocalWrite(queryClient);
    },
    networkMode: 'always' as const,
  };
}

/** One-way archive (spec Q1). Invalidates every occasions query, so the list drops the occasion. */
export function archiveOccasionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: occasionsMutationKeys.archive,
    mutationFn: (id: string) => occasionsRepository.archiveOccasion(id),
    onSuccess: () => {
      // Not returned: the screen closes without waiting for every list to read again.
      void afterLocalWrite(queryClient);
    },
    networkMode: 'always' as const,
  };
}

/**
 * Active occasions, newest date first, undated last, for the transaction forms' occasion picker.
 * No transaction counts (audit Jan 1, N2): the picker shows none. The Occasions tab reads its own
 * SQL pages (`useOccasionsPage`).
 */
export function useOccasions() {
  const query = useQuery(occasionsListQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    occasions: query.data ?? [],
    loading: query.isPending && !query.isError,
    error: query.isError ? occasionsErrorKey(query.error) : null,
    retry,
  };
}

/**
 * The Occasions tab page: SQL-paged occasions for one title search, with the matching total —
 * the tab never holds more than its loaded pages. The full-list `useOccasions` stays for the
 * transaction forms' occasion picker, which must show every occasion.
 */
export function useOccasionsPage(params: OccasionsPageParams) {
  const pages = useInfiniteQuery(occasionsPageQueryOptions(params));
  const countQuery = useQuery(occasionsCountQueryOptions);
  const featured = pages.data?.pages[0]?.featured ?? null;
  const occasions = useMemo(
    () =>
      (pages.data?.pages ?? [])
        .flatMap((page) => page.items)
        .filter((occasion) => occasion.id !== featured?.id),
    [pages.data, featured],
  );
  const total = pages.data?.pages[pages.data.pages.length - 1]?.total ?? 0;
  const failed = pages.isError ? pages.error : countQuery.error;
  const { refetch: refetchPages } = pages;
  const { refetch: refetchCount } = countQuery;
  const retry = useCallback(() => {
    void refetchPages();
    void refetchCount();
  }, [refetchPages, refetchCount]);
  return {
    /** The occasion on top; null while searching, or when none has a date. */
    featured,
    /** The others. */
    occasions,
    total,
    totalAll: countQuery.data ?? 0,
    loading: (pages.isPending || countQuery.isPending) && failed === null,
    error: failed !== null ? occasionsErrorKey(failed) : null,
    retry,
    // Never while the pages are refetching (after a save, or a new search or filter): a next
    // page read against changed data would skip or repeat rows, and TanStack's default would
    // cancel that refetch and keep the stale pages.
    fetchNextPage: () => {
      if (pages.hasNextPage && !pages.isFetching)
        void pages.fetchNextPage({ cancelRefetch: false });
    },
    hasMore: pages.hasNextPage ?? false,
    isFetchingNextPage: pages.isFetchingNextPage,
  };
}

/**
 * One occasion (active or archived) for Occasion Details / Edit, with its linked transactions a
 * page at a time in the picked order and narrowed by the page's search, and the count and total of
 * all of them, summed in SQL (audit Jan 1, M3): a big occasion reads one page to open.
 */
export function useOccasion(
  id: string,
  { order = 'newest', query: search = '' }: { order?: HistoryOrder; query?: string } = {},
) {
  const query = useQuery(occasionDetailQueryOptions(id));
  const summaryQuery = useQuery(occasionSummaryQueryOptions(id));
  const history = useInfiniteQuery(occasionHistoryQueryOptions(id, order, search));
  const { refetch } = query;
  const { refetch: refetchHistory } = history;
  const { refetch: refetchSummary } = summaryQuery;
  const retry = useCallback(() => void refetch(), [refetch]);
  const retryTransactions = useCallback(() => {
    void refetchHistory();
    void refetchSummary();
  }, [refetchHistory, refetchSummary]);
  const transactions = useMemo(
    () => (history.data?.pages ?? []).flatMap((page) => page.items),
    [history.data],
  );
  const summary = summaryQuery.data ?? null;
  const historyFailed = history.isError && history.data === undefined;
  const summaryFailed = summaryQuery.isError && summaryQuery.data === undefined;
  return {
    occasion: query.data ?? null,
    /** The pages read so far: in the picked order, narrowed by the search. */
    transactions,
    /** Every active transaction of the occasion: how many, and the sums. */
    summary,
    // Never read, so an empty `transactions` doesn't mean "none" (audit Dec 24, #25).
    transactionsFailed: historyFailed || summaryFailed,
    retryTransactions,
    transactionCount: summary?.count ?? 0,
    loading:
      (query.isPending ||
        (history.isPending && !history.isError) ||
        (summaryQuery.isPending && !summaryQuery.isError)) &&
      !query.isError,
    error: query.isError ? occasionsErrorKey(query.error) : null,
    retry,
    // Never while the history is refetching (after a save, or a new order or search).
    fetchMore: () => {
      if (history.hasNextPage && !history.isFetching)
        void history.fetchNextPage({ cancelRefetch: false });
    },
  };
}

/**
 * Add (no `id`) or Edit Occasion use case: save, then return to where the user came from, or hand
 * the saved occasion to `onSaved` (the transaction's picker, which calls `unlock` on opening). A
 * second tap while saving is ignored (one tap sequence = one occasion). A `not_found` edit
 * (archived meanwhile) surfaces `errors.notFound`; the screen offers the way back to the list.
 */
export function useSaveOccasion(id?: string, onSaved?: (occasion: Occasion) => void) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation(saveOccasionMutationOptions(queryClient));
  const { isPending, mutate } = mutation;
  const lock = useTapLock();

  const save = useCallback(
    (input: OccasionInput) =>
      lock.run(() =>
        mutate(
          { id, input },
          {
            onSuccess: (occasion) => (onSaved ? onSaved(occasion) : router.back()),
            onError: lock.release,
          },
        ),
      ),
    [id, lock, mutate, onSaved, router],
  );

  return {
    save,
    unlock: lock.release,
    saving: isPending,
    errorKey: mutation.isError ? occasionsErrorKey(mutation.error) : null,
  };
}

/** Delete (archive) an occasion: on success the list drops it and the user lands on the Occasions tab. */
export function useArchiveOccasion(id: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation(archiveOccasionMutationOptions(queryClient));
  const { isPending, mutate, reset } = mutation;
  const lock = useTapLock();

  const archive = useCallback(
    () =>
      lock.run(() =>
        mutate(id, {
          onSuccess: () => router.dismissTo('/occasions' as Href),
          onError: lock.release,
        }),
      ),
    [id, lock, mutate, router],
  );

  return {
    archive,
    archiving: isPending,
    errorKey: mutation.isError ? occasionsErrorKey(mutation.error) : null,
    reset,
  };
}
