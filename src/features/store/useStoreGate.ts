import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { isStarted, markStarted } from '@/services/backup/deviceState';
import { LocalStoreError } from '@/services/local/db';
import { openLocalStore } from '@/services/local/localStore';

export type StoreGateState =
  | 'opening'
  | 'ready'
  | 'failed'
  | 'upgrade_failed'
  | 'storage_full'
  | 'update_required'
  | 'unreadable';

export const storeGateKey = ['store', 'gate'] as const;

function stateOf(error: unknown): Exclude<StoreGateState, 'opening' | 'ready'> {
  if (!(error instanceof LocalStoreError)) return 'failed';
  switch (error.category) {
    case 'newer_schema':
      return 'update_required';
    case 'unreadable':
      return 'unreadable';
    case 'upgrade_failed':
      return 'upgrade_failed';
    case 'storage_full':
      return 'storage_full';
    default:
      return 'failed';
  }
}

/**
 * Opens the store and tells whether the start screen is behind us. A notebook that already holds
 * records (brought over from the account-based build) has nothing to start: it opens to Home.
 */
export async function openStoreGate(): Promise<{ started: boolean }> {
  const store = await openLocalStore();
  if (await isStarted()) return { started: true };
  const c = await store.counts();
  if (c.persons + c.occasions + c.transactions === 0) return { started: false };
  await markStarted();
  return { started: true };
}

/**
 * Opens the device's store before any screen of `(app)` draws. A newer or unreadable store stays
 * untouched (constitution IV); `started` is false until the start screen was passed.
 */
export function useStoreGate() {
  const query = useQuery({
    queryKey: storeGateKey,
    queryFn: openStoreGate,
    networkMode: 'always',
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });
  const state: StoreGateState = query.isPending
    ? 'opening'
    : query.isError
      ? stateOf(query.error)
      : 'ready';
  return {
    state,
    started: query.data?.started ?? false,
    retry: () => void query.refetch(),
  };
}

/** Marks the start screen passed, so `(app)` opens straight to Home from now on. */
export function useMarkStarted() {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await markStarted();
    queryClient.setQueryData(storeGateKey, { started: true });
  }, [queryClient]);
}
