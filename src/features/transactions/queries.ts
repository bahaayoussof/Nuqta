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
  retry: false,
  networkMode: 'always',
});

/** `Map<personId, { balanceMinor: bigint, status }>` — in memory only, never serialized. */
export const balancesQueryOptions = queryOptions({
  queryKey: transactionsKeys.balances,
  queryFn: () => repository.personBalances(),
  retry: false,
  networkMode: 'always',
});

export const occasionCountsQueryOptions = queryOptions({
  queryKey: transactionsKeys.occasionCounts,
  queryFn: () => repository.occasionTransactionCounts(),
  retry: false,
  networkMode: 'always',
});
