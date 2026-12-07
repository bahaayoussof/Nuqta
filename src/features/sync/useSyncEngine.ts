import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { occasionsKeys } from '@/features/occasions/useOccasions';
import { personsKeys } from '@/features/persons/usePersons';
import { transactionsKeys } from '@/features/transactions/queries';
import { type AccountStore, getActiveLocalAccount } from '@/services/local/accountStore';
import { syncEngine, type SyncEngineOptions } from '@/services/sync/syncEngine';

/** Per account, so one account's counts are never shown for another. */
export const syncStatusKey = (userId: string) => ['sync', 'status', userId] as const;

/**
 * Engine options for `store` (T033): the extra gate keeps it to the current local account; the
 * engine itself also requires the owner's server-accepted session and no pause before every send.
 */
export function syncEngineOptions(queryClient: QueryClient, store: AccountStore): SyncEngineOptions {
  return {
    gate: async () => (await getActiveLocalAccount()) === store.userId,
    onStatus: (status) => queryClient.setQueryData(syncStatusKey(store.userId), status),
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
    syncEngine.start(store, syncEngineOptions(queryClient, store));
    return () => syncEngine.stop();
  }, [queryClient, store]);
}
