import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  type AccountStore,
  completePendingRemovals,
  countQueuedOps,
  openAccountStore,
  rebuildAccountStore,
  setActiveLocalAccount,
  setCurrentStore,
} from '@/services/local/accountStore';
import { LocalStoreError } from '@/services/local/db';
import { initializeStore, resumeAfterSignIn, syncEngine } from '@/services/sync/syncEngine';

/** Guard states of contracts/ui-states.md §Guard states, plus `ready`. */
export type AccountStoreState =
  | 'initializing'
  | 'ready'
  | 'init_failed'
  | 'init_needs_connection'
  | 'upgrade_failed';

export interface LoadedAccountStore {
  store: AccountStore | null;
  state: Exclude<AccountStoreState, 'initializing'>;
  /** `upgrade_failed` only: nothing queued, so rebuilding from the server loses nothing (FR-032). */
  canRebuild: boolean;
}

export const accountStoreKey = (userId: string | null) => ['sync', 'store', userId] as const;

// T037: the account of the last explicit, successful sign-in, consumed by the next store load. A
// session that merely reappears (app open, token refresh) never sets it, so never resumes sync.
let explicitSignIn: string | null = null;

export function noteExplicitSignIn(userId: string): void {
  explicitSignIn = userId;
}

/**
 * Opens the signed-in account's store and, the first time, fills it from the server (US6). The
 * account becomes the current local account (a different previous one turns inactive, nothing is
 * moved or removed). Repositories see the store only once it is ready. After an explicit sign-in
 * of this same account, an `auth_required` pause is resumed (T037).
 */
export async function loadAccountStore(
  userId: string,
  profile: unknown,
): Promise<LoadedAccountStore> {
  const reauthenticated = explicitSignIn === userId;
  explicitSignIn = null;
  // Account switch: no run of the previous store survives the identity change.
  syncEngine.stop();
  setCurrentStore(null);
  await completePendingRemovals(); // T058: a removal cut short finishes before any store opens
  await setActiveLocalAccount(userId);
  let store: AccountStore;
  let initialized: boolean;
  try {
    ({ store, initialized } = await openAccountStore(userId));
  } catch (e) {
    if (e instanceof LocalStoreError && e.category === 'upgrade_failed') {
      return { store: null, state: 'upgrade_failed', canRebuild: (await countQueuedOps(userId)) === 0 };
    }
    return { store: null, state: 'init_failed', canRebuild: false };
  }
  if (!initialized) {
    const outcome = await initializeStore(store, profile).catch(() => 'init_failed' as const);
    if (outcome !== 'ready') return { store: null, state: outcome, canRebuild: false };
  } else if (profile) {
    await store.setProfile(profile); // FR-037: the last profile the session check returned
  }
  // Ownership was checked by `openAccountStore` (`owner_mismatch` never gets here).
  if (reauthenticated) await resumeAfterSignIn(store);
  setCurrentStore(store);
  return { store, state: 'ready', canRebuild: false };
}

/** The current account's local store for the `(app)` guard (T019/T020). */
export function useAccountStore(userId: string | null, profile: unknown) {
  const query = useQuery({
    queryKey: accountStoreKey(userId),
    queryFn: () => loadAccountStore(userId!, profile),
    enabled: userId !== null,
    // Local work: never paused by TanStack's online detection, never refetched on its own.
    networkMode: 'always',
    staleTime: Infinity,
    retry: false,
  });
  const { refetch } = query;

  const retry = useCallback(() => void refetch(), [refetch]);
  const rebuild = useCallback(async () => {
    if (!userId) return;
    await rebuildAccountStore(userId);
    await refetch();
  }, [refetch, userId]);

  let state: AccountStoreState = 'initializing';
  if (!query.isFetching) state = query.data?.state ?? (query.isError ? 'init_failed' : state);

  return {
    store: query.data?.store ?? null,
    state,
    canRebuild: query.data?.canRebuild ?? false,
    retry,
    rebuild,
  };
}
