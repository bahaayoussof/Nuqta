import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  type QueryClient,
} from '@tanstack/react-query';

import { LIST_PAGE_SIZE } from '@/services/local/localStore';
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

/** One person's active transactions, newest first (Person details history). */
export const personTransactionsQueryOptions = (personId: string) =>
  queryOptions({
    queryKey: transactionsKeys.forPerson(personId),
    queryFn: () => repository.listTransactionsFor({ personId }),
    ...LOCAL_READ,
  });

/** One occasion's active transactions, newest first (Occasion details history). */
export const occasionTransactionsQueryOptions = (occasionId: string) =>
  queryOptions({
    queryKey: transactionsKeys.forOccasion(occasionId),
    queryFn: () => repository.listTransactionsFor({ occasionId }),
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
