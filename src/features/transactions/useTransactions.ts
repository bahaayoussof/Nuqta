import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { guardedMutate } from '@/features/persons/usePersons';
import * as repository from '@/services/transactions/transactionsRepository';
import type { TransactionInput } from '@/types/transactions';

import {
  LOCAL_READ,
  recentTransactionsQueryOptions,
  transactionsKeys,
  transactionsListQueryOptions,
} from './queries';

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
 * occasion counts live under `transactions` (see `transactionsKeys`), and no persons or occasions
 * query reads transactions, so those are not refetched.
 */
export function afterTransactionWrite(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: transactionsKeys.all });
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
    onSuccess: () => afterTransactionWrite(queryClient),
    networkMode: 'always' as const,
  };
}

export function archiveTransactionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: transactionsMutationKeys.archive,
    mutationFn: (id: string) => repository.archiveTransaction(id),
    onSuccess: () => afterTransactionWrite(queryClient),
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
  return {
    transaction: query.data ?? null,
    loading: query.isPending && !query.isError,
    error: query.isError ? transactionsErrorKey(query.error) : null,
  };
}

/** Record (no `id`) or edit; a second tap while saving is ignored (US1 #10). */
export function useSaveTransaction(id?: string, onSaved?: () => void) {
  const queryClient = useQueryClient();
  const mutation = useMutation(saveTransactionMutationOptions(queryClient));
  const { isPending, mutate } = mutation;
  const save = useCallback(
    (input: TransactionInput) =>
      guardedMutate(
        { isPending, mutate: (variables) => mutate(variables, { onSuccess: () => onSaved?.() }) },
        { id, input },
      ),
    [id, isPending, mutate, onSaved],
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
  const archive = useCallback(
    () =>
      guardedMutate(
        { isPending, mutate: (v) => mutate(v, { onSuccess: () => onArchived?.() }) },
        id,
      ),
    [id, isPending, mutate, onArchived],
  );
  return {
    archive,
    archiving: isPending,
    errorKey: mutation.isError ? transactionsErrorKey(mutation.error) : null,
    reset,
  };
}
