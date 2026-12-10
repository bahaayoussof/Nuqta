import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  type AccountStore,
  blockedStoreState,
  type BlockedStoreState,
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
  /** 007: `update_required` / `unreadable` — the store stays unopened (FR-025g, FR-025k). */
  state: Exclude<AccountStoreState, 'initializing'> | BlockedStoreState;
  /**
   * `upgrade_failed` only: detection proved a supported version and nothing is queued, so
   * rebuilding from the server loses nothing (FR-032, FR-025k).
   */
  canRebuild: boolean;
}

export type GuardAction = 'retry' | 'rebuild' | 'signOut' | 'remove';

const GUARD_BODY = {
  initializing: 'init.preparing',
  init_failed: 'init.failed',
  init_needs_connection: 'init.needsConnection',
  upgrade_failed: 'init.upgradeFailed',
  unreadable: 'init.upgradeFailed',
  update_required: 'updateRequired.body',
} as const;

/**
 * What a non-ready guard state shows (`sync` copy keys) and which actions it offers. Update
 * required offers Sign out only; unreadable offers Retry and the double-confirmed removal, never
 * rebuild (spec §Copy flow rules).
 */
export function guardView(
  state: Exclude<AccountStoreState, 'ready'> | BlockedStoreState,
  canRebuild: boolean,
): { title: string | null; body: string; actions: GuardAction[] } {
  const actions: Record<typeof state, GuardAction[]> = {
    initializing: [],
    init_failed: ['retry'],
    init_needs_connection: ['retry'],
    upgrade_failed: canRebuild ? ['retry', 'rebuild'] : ['retry'],
    unreadable: ['retry', 'remove'],
    update_required: ['signOut'],
  };
  return {
    title: state === 'update_required' ? 'updateRequired.title' : null,
    body: GUARD_BODY[state],
    actions: actions[state],
  };
}

export const accountStoreKey = (userId: string | null) => ['sync', 'store', userId] as const;

// T037: the account of the last explicit, successful sign-in, consumed by the next store load. A
// session that merely reappears (app open, token refresh) never sets it, so never resumes sync.
let explicitSignIn: string | null = null;

export function noteExplicitSignIn(userId: string): void {
  explicitSignIn = userId;
}

const updatedAt = (profile: unknown) => {
  const at = (profile as { updatedAt?: unknown } | null)?.updatedAt;
  return typeof at === 'string' ? Date.parse(at) : NaN;
};

/**
 * The app opens from the device's saved profile and confirms it online in the background; that
 * confirmation can save a newer profile before this load writes the one it was given. A profile
 * older than the saved one is not written back over it.
 */
async function holdsNewerProfile(store: AccountStore, profile: unknown): Promise<boolean> {
  return updatedAt(await store.profile()) > updatedAt(profile);
}

// Each load takes a number; only the newest one may change the current local account or publish
// its store. An older load still running (the account changed while it opened) ends unpublished.
let latestLoad = 0;
const SUPERSEDED: LoadedAccountStore = { store: null, state: 'init_failed', canRebuild: false };

/**
 * Opens the signed-in account's store and, the first time, fills it from the server (US6). The
 * account becomes the current local account (a different previous one turns inactive, nothing is
 * moved or removed). Repositories see the store only once it is ready. After an explicit sign-in
 * of this same account, an `auth_required` pause is resumed (T037). A load overtaken by a newer one
 * (e.g. the session check settled on another account) publishes nothing.
 */
export async function loadAccountStore(
  userId: string,
  profile: unknown,
): Promise<LoadedAccountStore> {
  const load = ++latestLoad;
  const superseded = () => load !== latestLoad;
  const reauthenticated = explicitSignIn === userId;
  explicitSignIn = null;
  // Account switch: no run of the previous store survives the identity change.
  syncEngine.stop();
  setCurrentStore(null);
  await completePendingRemovals(); // T058: a removal cut short finishes before any store opens
  if (superseded()) return SUPERSEDED;
  await setActiveLocalAccount(userId);
  if (superseded()) return SUPERSEDED;
  let store: AccountStore;
  let initialized: boolean;
  try {
    ({ store, initialized } = await openAccountStore(userId));
  } catch (e) {
    const blocked = blockedStoreState(e);
    if (blocked) return { store: null, state: blocked, canRebuild: false };
    if (e instanceof LocalStoreError && e.category === 'upgrade_failed') {
      return { store: null, state: 'upgrade_failed', canRebuild: (await countQueuedOps(userId)) === 0 };
    }
    return { store: null, state: 'init_failed', canRebuild: false };
  }
  if (!initialized) {
    const outcome = await initializeStore(store, profile).catch(() => 'init_failed' as const);
    if (outcome !== 'ready') return { store: null, state: outcome, canRebuild: false };
  } else if (profile && !(await holdsNewerProfile(store, profile))) {
    await store.setProfile(profile); // FR-037: the last profile the session check returned
  }
  if (superseded()) return SUPERSEDED;
  // Ownership was checked by `openAccountStore` (`owner_mismatch` never gets here).
  if (reauthenticated) await resumeAfterSignIn(store);
  if (superseded()) return SUPERSEDED;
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

  let state: AccountStoreState | BlockedStoreState = 'initializing';
  if (!query.isFetching) state = query.data?.state ?? (query.isError ? 'init_failed' : state);

  return {
    store: query.data?.store ?? null,
    state,
    canRebuild: query.data?.canRebuild ?? false,
    retry,
    rebuild,
  };
}
