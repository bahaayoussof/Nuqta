import { queryOptions, type QueryClient } from '@tanstack/react-query';

import * as repository from '@/services/transactions/transactionsRepository';

/**
 * TanStack Query keys and read queries of transactions (005 research R10), shared with the
 * persons/occasions hooks. Balances and occasion counts live under `transactions`, so every
 * transaction change refreshes them. Local store reads: never paused by online detection (004).
 */
export const transactionsKeys = {
  all: ['transactions'] as const,
  list: ['transactions', 'list'] as const,
  details: ['transactions', 'detail'] as const,
  detail: (id: string) => ['transactions', 'detail', id] as const,
  balances: ['transactions', 'balances'] as const,
  occasionCounts: ['transactions', 'occasionCounts'] as const,
};

/**
 * Options of every local data read. No retry: a failure surfaces at once and retrying is the
 * user's action. Never paused by online detection. Never stale on its own: every local write
 * invalidates what it changed, a sync run that changed data invalidates all of it, and a store
 * that becomes current marks all of it stale. Opening a details screen again then shows the
 * cache at once instead of re-reading the record, the balances and every transaction.
 */
export const LOCAL_READ = { retry: false, networkMode: 'always', staleTime: Infinity } as const;

/** Person/occasion saved: the list and every mounted detail carry personName / occasionTitle. */
export function invalidateTransactionNames(queryClient: QueryClient) {
  return Promise.all(
    [transactionsKeys.list, transactionsKeys.details].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

export const transactionsListQueryOptions = queryOptions({
  queryKey: transactionsKeys.list,
  queryFn: () => repository.listActiveTransactions(),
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
