import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { askForNotificationsOnce } from '@/features/notifications/useNotifications';
import { occasionsKeys } from '@/features/occasions/useOccasions';
import { personsKeys } from '@/features/persons/usePersons';
import { useTapLock } from '@/hooks/useTapLock';
import * as repository from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

import {
  LOCAL_READ,
  recentTransactionsQueryOptions,
  transactionsCountsQueryOptions,
  transactionsKeys,
  transactionsListQueryOptions,
  transactionsPageQueryOptions,
} from './queries';
import type { TransactionFilters } from './search';

export { transactionsKeys, transactionsListQueryOptions };

export const transactionsMutationKeys = {
  save: ['transactions', 'save'] as const,
  archive: ['transactions', 'archive'] as const,
};

export const transactionDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: transactionsKeys.detail(id),
    queryFn: () => repository.getTransaction(id),
    ...LOCAL_READ,
  });

export type TransactionsErrorKey =
  | 'errors.generic'
  | 'errors.notFound'
  | 'errors.personArchived'
  | 'errors.occasionArchived'
  | 'errors.storageFull';

export function transactionsErrorKey(error: unknown): TransactionsErrorKey {
  const category = error instanceof repository.TransactionsRepositoryError ? error.category : null;
  if (category === 'not_found') return 'errors.notFound';
  if (category === 'person_archived') return 'errors.personArchived';
  if (category === 'occasion_archived') return 'errors.occasionArchived';
  if (category === 'storage_full') return 'errors.storageFull';
  return 'errors.generic';
}

/**
 * Saved locally: every list, balance and count that can show the change is refreshed. Balances and
 * occasion counts live under `transactions` (see `transactionsKeys`), and the SQL-paged tabs read
 * transactions too: a Persons page carries each person's balance and status (and the chips count
 * by status), and an Occasions page carries each occasion's transaction count.
 */
export function afterTransactionWrite(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: transactionsKeys.all }),
    queryClient.invalidateQueries({ queryKey: personsKeys.pages }),
    queryClient.invalidateQueries({ queryKey: personsKeys.counts }),
    queryClient.invalidateQueries({ queryKey: occasionsKeys.pages }),
  ]);
}

export interface SaveTransactionVariables {
  id?: string;
  input: TransactionInput;
}

export function saveTransactionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: transactionsMutationKeys.save,
    mutationFn: ({ id, input }: SaveTransactionVariables) =>
      id ? repository.updateTransaction(id, input) : repository.createTransaction(input),
    onSuccess: (_?: unknown, vars?: SaveTransactionVariables) => {
      // Not returned: the screen closes without waiting for every list to read again.
      void afterTransactionWrite(queryClient);
      // The first new transaction is when notifications are asked about, once (1.2.0).
      if (vars && !vars.id) void askForNotificationsOnce();
    },
    networkMode: 'always' as const,
  };
}

export function archiveTransactionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: transactionsMutationKeys.archive,
    mutationFn: (id: string) => repository.archiveTransaction(id),
    onSuccess: () => {
      // Not returned: the screen closes without waiting for every list to read again.
      void afterTransactionWrite(queryClient);
    },
    networkMode: 'always' as const,
  };
}

export function useTransactions() {
  const query = useQuery(transactionsListQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    transactions: query.data ?? [],
    loading: query.isPending && !query.isError,
    error: query.isError ? transactionsErrorKey(query.error) : null,
    retry,
  };
}

/**
 * The Transactions tab page: SQL-paged rows for one search + filter, the chip counts, and the
 * matching total — the tab never holds more than its loaded pages. The full-list
 * `useTransactions` stays for the person/occasion details' history, which filters by one id
 * over the whole list.
 */
export function useTransactionsPage({
  query,
  filters,
}: {
  query: string;
  filters: TransactionFilters;
}) {
  const pages = useInfiniteQuery(transactionsPageQueryOptions({ query, filters }));
  const countsQuery = useQuery(transactionsCountsQueryOptions);
  const transactions = useMemo(
    () => (pages.data?.pages ?? []).flatMap((page) => page.items),
    [pages.data],
  );
  const total = pages.data?.pages[pages.data.pages.length - 1]?.total ?? 0;
  const failed = pages.isError ? pages.error : countsQuery.error;
  const { refetch: refetchPages } = pages;
  const { refetch: refetchCounts } = countsQuery;
  const retry = useCallback(() => {
    void refetchPages();
    void refetchCounts();
  }, [refetchPages, refetchCounts]);
  return {
    transactions,
    counts: countsQuery.data ?? { all: 0, RECEIVED: 0, PAID: 0 },
    total,
    loading: (pages.isPending || countsQuery.isPending) && failed === null,
    error: failed !== null ? transactionsErrorKey(failed) : null,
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

/** Home's recent transactions: the newest five, read as a page — never the whole list. */
export function useRecentTransactions() {
  const query = useQuery(recentTransactionsQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    transactions: query.data ?? [],
    loading: query.isPending && !query.isError,
    error: query.isError ? transactionsErrorKey(query.error) : null,
    retry,
  };
}

export function useTransaction(id: string) {
  const query = useQuery(transactionDetailQueryOptions(id));
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    transaction: query.data ?? null,
    loading: query.isPending && !query.isError,
    error: query.isError ? transactionsErrorKey(query.error) : null,
    retry,
  };
}

/** Record (no `id`) or edit; a second tap while saving is ignored (US1 #10). */
export function useSaveTransaction(id?: string, onSaved?: () => void) {
  const queryClient = useQueryClient();
  const mutation = useMutation(saveTransactionMutationOptions(queryClient));
  const { isPending, mutate } = mutation;
  const lock = useTapLock();
  const save = useCallback(
    (input: TransactionInput) =>
      lock.run(() =>
        mutate({ id, input }, { onSuccess: () => onSaved?.(), onError: lock.release }),
      ),
    [id, lock, mutate, onSaved],
  );
  return {
    save,
    saving: isPending,
    errorKey: mutation.isError ? transactionsErrorKey(mutation.error) : null,
  };
}

export function useArchiveTransaction(id: string, onArchived?: () => void) {
  const queryClient = useQueryClient();
  const mutation = useMutation(archiveTransactionMutationOptions(queryClient));
  const { isPending, mutate, reset } = mutation;
  const lock = useTapLock();
  const archive = useCallback(
    () => lock.run(() => mutate(id, { onSuccess: () => onArchived?.(), onError: lock.release })),
    [id, lock, mutate, onArchived],
  );
  return {
    archive,
    archiving: isPending,
    errorKey: mutation.isError ? transactionsErrorKey(mutation.error) : null,
    reset,
  };
}
