import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { guardedMutate } from '@/features/persons/usePersons';
import {
  occasionCountsQueryOptions,
  transactionsKeys,
  transactionsListQueryOptions,
} from '@/features/transactions/queries';
import * as occasionsRepository from '@/services/occasions/occasionsRepository';
import { syncEngine } from '@/services/sync/syncEngine';
import type { OccasionInput } from '@/types/occasions';

/** TanStack Query keys for occasions. Every occasions mutation invalidates `all` (persons untouched). */
export const occasionsKeys = {
  all: ['occasions'] as const,
  list: ['occasions', 'list'] as const,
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
  retry: false,
  networkMode: 'always',
});

export const occasionDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: occasionsKeys.detail(id),
    queryFn: () => occasionsRepository.getOccasion(id),
    retry: false,
    networkMode: 'always',
  });

export type OccasionsErrorKey =
  'errors.network' | 'errors.generic' | 'errors.notFound' | 'errors.storageFull';

/** Maps a failed occasions call to its `occasions`-namespace copy (contracts/occasions-service.md). */
export function occasionsErrorKey(error: unknown): OccasionsErrorKey {
  const category =
    error instanceof occasionsRepository.OccasionsRepositoryError ? error.category : null;
  if (category === 'network') return 'errors.network';
  if (category === 'not_found') return 'errors.notFound';
  if (category === 'storage_full') return 'errors.storageFull';
  return 'errors.generic';
}

/** Saved locally: refresh every occasions query and let the engine send the change (004). */
function afterLocalWrite(queryClient: QueryClient) {
  syncEngine.trigger();
  void queryClient.invalidateQueries({ queryKey: transactionsKeys.list }); // 005: titles in rows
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
    onSuccess: () => afterLocalWrite(queryClient),
    networkMode: 'always' as const,
  };
}

/** One-way archive (spec Q1). Invalidates every occasions query, so the list drops the occasion. */
export function archiveOccasionMutationOptions(queryClient: QueryClient) {
  return {
    mutationKey: occasionsMutationKeys.archive,
    mutationFn: (id: string) => occasionsRepository.archiveOccasion(id),
    onSuccess: () => afterLocalWrite(queryClient),
    networkMode: 'always' as const,
  };
}

/** Active occasions for the Occasions List, in server order (newest date first, undated last). */
export function useOccasions() {
  const query = useQuery(occasionsListQueryOptions);
  const counts = useQuery(occasionCountsQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  return {
    occasions: query.data ?? [],
    /** 005: active transactions per occasion (`occasionCounts()`); missing id = 0. */
    transactionCounts: counts.data ?? NO_COUNTS,
    loading: query.isPending && !query.isError,
    error: query.isError ? occasionsErrorKey(query.error) : null,
    retry,
  };
}

const NO_COUNTS: ReadonlyMap<string, number> = new Map();

/**
 * One occasion (active or archived) for Occasion Details / Edit, with its linked transactions
 * (newest first) and their count (005).
 */
export function useOccasion(id: string) {
  const query = useQuery(occasionDetailQueryOptions(id));
  const counts = useQuery(occasionCountsQueryOptions);
  const list = useQuery(transactionsListQueryOptions);
  const { refetch } = query;
  const retry = useCallback(() => void refetch(), [refetch]);
  const transactions = useMemo(
    () => (list.data ?? []).filter((t) => t.occasionId === id),
    [list.data, id],
  );
  return {
    occasion: query.data ?? null,
    transactions,
    transactionCount: counts.data?.get(id) ?? 0,
    loading: query.isPending && !query.isError,
    error: query.isError ? occasionsErrorKey(query.error) : null,
    retry,
  };
}

/**
 * Add (no `id`) or Edit Occasion use case: save, then return to where the user came from. A
 * second tap while saving is ignored (one tap sequence = one occasion). A `not_found` edit
 * (archived meanwhile) surfaces `errors.notFound`; the screen offers the way back to the list.
 */
export function useSaveOccasion(id?: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const mutation = useMutation(saveOccasionMutationOptions(queryClient));
  const { isPending, mutate } = mutation;

  const save = useCallback(
    (input: OccasionInput) =>
      guardedMutate(
        { isPending, mutate: (variables) => mutate(variables, { onSuccess: () => router.back() }) },
        { id, input },
      ),
    [id, isPending, mutate, router],
  );

  return {
    save,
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

  const archive = useCallback(
    () =>
      guardedMutate(
        {
          isPending,
          mutate: (variables) =>
            mutate(variables, { onSuccess: () => router.dismissTo('/occasions' as Href) }),
        },
        id,
      ),
    [id, isPending, mutate, router],
  );

  return {
    archive,
    archiving: isPending,
    errorKey: mutation.isError ? occasionsErrorKey(mutation.error) : null,
    reset,
  };
}
