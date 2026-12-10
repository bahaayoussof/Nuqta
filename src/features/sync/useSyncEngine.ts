import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { occasionsKeys } from '@/features/occasions/useOccasions';
import { personsKeys } from '@/features/persons/usePersons';
import { transactionsKeys } from '@/features/transactions/queries';
import { type AccountStore, getActiveLocalAccount, type StoreStatus } from '@/services/local/accountStore';
import { syncEngine, type SyncEngineOptions } from '@/services/sync/syncEngine';

import {
  INITIAL_SYNC_PROGRESS,
  nextSyncProgress,
  type SyncProgressState,
  syncProgressKey,
  syncRunningKey,
  syncStatusKey,
} from './useSyncStatus';

export { syncStatusKey };

/**
 * Engine options for `store` (T033): the extra gate keeps it to the current local account; the
 * engine itself also requires the owner's server-accepted session and no pause before every send.
 */
export function syncEngineOptions(queryClient: QueryClient, store: AccountStore): SyncEngineOptions {
  return {
    gate: async () => (await getActiveLocalAccount()) === store.userId,
    onRunningChange: (running) => {
      queryClient.setQueryData(syncRunningKey(store.userId), running);
      const cached = queryClient.getQueryData<StoreStatus>(syncStatusKey(store.userId));
      const remaining = cached ? cached.pending + cached.inFlight : 0;
      queryClient.setQueryData<SyncProgressState>(
        syncProgressKey(store.userId),
        (prev = INITIAL_SYNC_PROGRESS) => nextSyncProgress(prev, remaining, running),
      );
    },
    onStatus: (status) => {
      queryClient.setQueryData(syncStatusKey(store.userId), status);
      const running = queryClient.getQueryData<boolean>(syncRunningKey(store.userId)) ?? false;
      queryClient.setQueryData<SyncProgressState>(
        syncProgressKey(store.userId),
        (prev = INITIAL_SYNC_PROGRESS) =>
          nextSyncProgress(prev, status.pending + status.inFlight, running),
      );
    },
    onChange: () => {
      void queryClient.invalidateQueries({ queryKey: personsKeys.all });
      void queryClient.invalidateQueries({ queryKey: occasionsKeys.all });
      void queryClient.invalidateQueries({ queryKey: transactionsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['sync', 'issues', store.userId] });
    },
  };
}

/**
 * Runs the sync engine for the ready store of the current local account (`null` → stopped).
 * Unmount or a different store stops it first, so a run never outlives its account.
 */
export function useSyncEngine(store: AccountStore | null) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!store) return;
    // Local reads never go stale on their own (LOCAL_READ): whatever was cached before this store
    // became current (a rebuilt or re-opened store) is re-read on its next use.
    for (const queryKey of [personsKeys.all, occasionsKeys.all, transactionsKeys.all]) {
      void queryClient.invalidateQueries({ queryKey, refetchType: 'none' });
    }
    syncEngine.start(store, syncEngineOptions(queryClient, store));
    return () => {
      syncEngine.stop();
      queryClient.setQueryData(syncRunningKey(store.userId), false);
      queryClient.setQueryData(syncProgressKey(store.userId), INITIAL_SYNC_PROGRESS);
    };
  }, [queryClient, store]);
}
