import { useQuery } from '@tanstack/react-query';

import { currentStoreOrNull, type StoreStatus } from '@/services/local/accountStore';

import { syncStatusKey } from './useSyncEngine';

/** contracts/ui-states.md §App-wide indicator. */
export type SyncIndicatorState =
  | 'synced'
  | 'offline_pending'
  | 'waiting'
  | 'syncing'
  | 'attention'
  | 'sign_in_required'
  | 'deletion_pending'
  | 'account_deleted';

export type SyncIndicator = { state: SyncIndicatorState; n: number };

const PAUSED = {
  auth_required: 'sign_in_required',
  deletion_pending: 'deletion_pending',
  account_deleted: 'account_deleted',
} as const;

/**
 * Sync pauses first (count still shown), then blocked records (need an action), then in flight,
 * then pending. `n` = unsynchronized for a pause, blocked for attention, otherwise not yet sent.
 */
export function syncIndicator(s: StoreStatus): SyncIndicator {
  if (s.paused) return { state: PAUSED[s.paused], n: s.unsynchronized };
  if (s.blocked > 0) return { state: 'attention', n: s.blocked };
  const n = s.pending + s.inFlight;
  if (s.inFlight > 0) return { state: 'syncing', n };
  if (s.pending === 0) return { state: 'synced', n: 0 };
  // `waiting` = a server retry is scheduled. Never tried (offline from the start: no usable
  // session to send with) reads as offline — quickstart §3.3.
  const offline = s.lastError === null || s.lastError === 'network' || s.lastError === 'timeout';
  return { state: offline ? 'offline_pending' : 'waiting', n };
}

/**
 * What tapping the indicator does. Deletion states never offer an ordinary sign-in: Retry is the
 * status check (T063), and keep/remove opens only for a confirmed deletion (T047).
 */
export function indicatorAction(state: SyncIndicatorState) {
  if (state === 'offline_pending' || state === 'waiting') return 'foreground' as const;
  if (state === 'attention') return 'issues' as const;
  if (state === 'sign_in_required') return 'signIn' as const;
  if (state === 'deletion_pending') return 'retryDeletion' as const;
  if (state === 'account_deleted') return 'keepOrRemove' as const;
  return null;
}

/**
 * Indicator of the current local account. The engine pushes status after every run, but pauses set
 * with the engine stopped (deletion, rejected session) and mid-run `syncing` never reach that push.
 */
// ponytail: polls a local count; a store change subscription if this ever shows up in profiling
const STATUS_POLL_MS = 3_000;

export function useSyncStatus(): SyncIndicator {
  const store = currentStoreOrNull();
  const { data } = useQuery({
    queryKey: syncStatusKey(store?.userId ?? ''),
    queryFn: () => store!.status(),
    enabled: store !== null,
    refetchInterval: STATUS_POLL_MS,
    retry: false, // the store may already be closed by a sign-out
    networkMode: 'always', // local read
  });
  return data ? syncIndicator(data) : { state: 'synced', n: 0 };
}
