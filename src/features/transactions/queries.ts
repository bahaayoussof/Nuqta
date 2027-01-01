import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import { type HistoryOrder, LIST_PAGE_SIZE } from '@/services/db/localStore';
import * as repository from '@/services/transactions/transactionsRepository';

import type { TransactionFilters } from './search';

/**
 * TanStack Query keys and read queries of transactions (005 research R10), shared with the
 * persons/occasions hooks. Balances and occasion counts live under `transactions`, so every
 * transaction change refreshes them. Local store reads: never paused by online detection (004).
 */
export const transactionsKeys = {
  all: ['transactions'] as const,
  list: ['transactions', 'list'] as const,
  /** Under `list`: a person or occasion rename refreshes it with the full list. */
  forPerson: (id: string) => ['transactions', 'list', 'person', id] as const,
  forOccasion: (id: string) => ['transactions', 'list', 'occasion', id] as const,
  personHistory: (id: string, order: HistoryOrder) =>
    ['transactions', 'list', 'person', id, { order }] as const,
  occasionHistory: (id: string, order: HistoryOrder, query: string) =>
    ['transactions', 'list', 'occasion', id, { order, query }] as const,
  personSummary: (id: string) => ['transactions', 'summary', 'person', id] as const,
  occasionSummary: (id: string) => ['transactions', 'summary', 'occasion', id] as const,
  page: (params: { query: string; filters: TransactionFilters }) =>
    ['transactions', 'page', params] as const,
  counts: ['transactions', 'counts'] as const,
  recent: ['transactions', 'recent'] as const,
  details: ['transactions', 'detail'] as const,
  detail: (id: string) => ['transactions', 'detail', id] as const,
  balances: ['transactions', 'balances'] as const,
  occasionCounts: ['transactions', 'occasionCounts'] as const,
};

/**
 * Options of every local data read. No retry: a failure surfaces at once and retrying is the
 * user's action. Never paused by online detection. Never stale on its own: every local write
 * invalidates what it changed, and a restore or merge of a backup marks all of it stale. Opening a details screen again then shows the
 * cache at once instead of re-reading the record, the balances and every transaction.
 */
export const LOCAL_READ = { retry: false, networkMode: 'always', staleTime: Infinity } as const;

/** Person/occasion saved: the list, the recent five and every mounted detail carry personName / occasionTitle. */
export function invalidateTransactionNames(queryClient: QueryClient) {
  return Promise.all(
    [
      transactionsKeys.list,
      transactionsKeys.recent,
      transactionsKeys.details,
      ['transactions', 'page'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

export const transactionsListQueryOptions = queryOptions({
  queryKey: transactionsKeys.list,
  queryFn: () => repository.listActiveTransactions(),
  ...LOCAL_READ,
});

type HistoryPage = Awaited<ReturnType<typeof repository.listHistoryPage>>;

/**
 * How far ahead of the end of a details screen's history the next page is read, in screen
 * heights (`onEndReachedThreshold`): a page is about five screens of rows, so the next one lands
 * while two are still left to scroll, and the list never waits at its end.
 */
export const HISTORY_PREFETCH_SCREENS = 2;

/** The next page starts after every row read so far, while the last page says one follows. */
const nextHistoryOffset = (last: HistoryPage, pages: HistoryPage[]) =>
  last.hasMore ? pages.reduce((n, page) => n + page.items.length, 0) : undefined;

/**
 * One person's active transactions, a page at a time, in the order picked on their page (audit
 * Jan 1, M3: a person with hundreds of transactions no longer reads them all to open). A new
 * order keeps the rows on screen until its first page lands.
 */
export const personHistoryQueryOptions = (personId: string, order: HistoryOrder = 'newest') =>
  infiniteQueryOptions({
    queryKey: transactionsKeys.personHistory(personId, order),
    queryFn: ({ pageParam }) => repository.listHistoryPage({ personId, order, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: nextHistoryOffset,
    placeholderData: keepPreviousData,
    ...LOCAL_READ,
  });

/**
 * One occasion's active transactions, a page at a time, in the order picked on its page and
 * narrowed by its search (the person's name or the note). A new order or search keeps the rows
 * on screen until its first page lands, instead of an empty list on every keystroke.
 */
export const occasionHistoryQueryOptions = (
  occasionId: string,
  order: HistoryOrder = 'newest',
  query = '',
) =>
  infiniteQueryOptions({
    queryKey: transactionsKeys.occasionHistory(occasionId, order, query.trim()),
    queryFn: ({ pageParam }) =>
      repository.listHistoryPage({ occasionId, order, query: query.trim(), offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: nextHistoryOffset,
    placeholderData: keepPreviousData,
    ...LOCAL_READ,
  });

/** A person's transaction count and what was received and paid, summed in SQL. */
export const personSummaryQueryOptions = (personId: string) =>
  queryOptions({
    queryKey: transactionsKeys.personSummary(personId),
    queryFn: () => repository.historySummary({ personId }),
    ...LOCAL_READ,
  });

/** An occasion's transaction count and its sums, summed in SQL. */
export const occasionSummaryQueryOptions = (occasionId: string) =>
  queryOptions({
    queryKey: transactionsKeys.occasionSummary(occasionId),
    queryFn: () => repository.historySummary({ occasionId }),
    ...LOCAL_READ,
  });

/**
 * The Transactions tab page: SQL-paged rows for one search + filter, newest first. The next
 * offset comes from the matching total, so a full last page costs no empty fetch.
 */
export const transactionsPageQueryOptions = (params: {
  query: string;
  filters: TransactionFilters;
}) =>
  infiniteQueryOptions({
    queryKey: transactionsKeys.page(params),
    queryFn: ({ pageParam }) =>
      repository.listTransactionsPage({
        query: params.query,
        direction: params.filters.direction,
        personId: params.filters.personId,
        occasionId: params.filters.occasionId,
        offset: pageParam,
      }),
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

/** Transactions chip counts over every active transaction (not narrowed by search). */
export const transactionsCountsQueryOptions = queryOptions({
  queryKey: transactionsKeys.counts,
  queryFn: () => repository.countTransactionsByDirection(),
  ...LOCAL_READ,
});

/** Home's recent transactions: the newest five, from their own query (not the full list). */
export const recentTransactionsQueryOptions = queryOptions({
  queryKey: transactionsKeys.recent,
  queryFn: () => repository.listRecentTransactions(),
  ...LOCAL_READ,
});

/** `Map<personId, { balanceMinor: bigint, status }>` — in memory only, never serialized. */
export const balancesQueryOptions = queryOptions({
  queryKey: transactionsKeys.balances,
  queryFn: () => repository.personBalances(),
  ...LOCAL_READ,
});

export const occasionCountsQueryOptions = queryOptions({
  queryKey: transactionsKeys.occasionCounts,
  queryFn: () => repository.occasionTransactionCounts(),
  ...LOCAL_READ,
});
