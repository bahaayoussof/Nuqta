import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import {
  currentStoreOrNull,
  onStoreStatusChange,
  type StoreStatus,
} from '@/services/local/accountStore';
import { syncEngine } from '@/services/sync/syncEngine';

/** Per account, so one account's counts are never shown for another. */
export const syncStatusKey = (userId: string) => ['sync', 'status', userId] as const;
export const syncRunningKey = (userId: string) => ['sync', 'running', userId] as const;
export const syncProgressKey = (userId: string) => ['sync', 'progress', userId] as const;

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

export type SyncIndicator = { state: SyncIndicatorState; n: number; percent?: number };

export type SyncProgressState = {
  active: boolean;
  total: number;
  prevRemaining: number;
};

export const INITIAL_SYNC_PROGRESS: SyncProgressState = {
  active: false,
  total: 0,
  prevRemaining: 0,
};

/**
 * Tracks the total pending items for the active sync run. If new items are queued mid-run
 * (`remaining > prevRemaining`), the total increases by the newly added items so progress
 * reflects the updated outbox without resetting already-completed work.
 */
export function nextSyncProgress(
  prev: SyncProgressState,
  remaining: number,
  isRunning: boolean,
): SyncProgressState {
  if (!isRunning) return INITIAL_SYNC_PROGRESS;
  const clampedRemaining = Math.max(0, remaining);
  if (!prev.active) {
    return { active: true, total: clampedRemaining, prevRemaining: clampedRemaining };
  }
  const added = clampedRemaining > prev.prevRemaining ? clampedRemaining - prev.prevRemaining : 0;
  return {
    active: true,
    total: prev.total + added,
    prevRemaining: clampedRemaining,
  };
}

export function computeSyncPercent(total: number, remaining: number): number {
  if (total <= 0) return 0;
  const completed = Math.max(0, total - Math.max(0, remaining));
  const raw = Math.round((completed / total) * 100);
  // Cap at 99% so the bar never sits at 100% while post-upload pulls finish.
  return Math.min(99, Math.max(0, raw));
}

/**
 * Picks between the two sync copy forms without CLDR plural rules:
 * - Arabic: `3 <= count <= 10` uses `<base>Few`, everything else uses `<base>`.
 * - English: `count === 1` uses `<base>One`, everything else uses `<base>`.
 */
export const SYNC_MILESTONES = [25, 50, 75] as const;

export type SyncAnnouncementTracker = {
  state: SyncIndicatorState;
  lastMilestone: number;
};

export const INITIAL_ANNOUNCEMENT_TRACKER: SyncAnnouncementTracker = {
  state: 'synced',
  lastMilestone: 0,
};

/**
 * Computes the next screen-reader announcement (if any) without announcing every percent step:
 * - State change into `syncing`: announces syncing started.
 * - While `syncing`: announces only when crossing 25, 50, or 75%.
 * - State change from `syncing` to `synced`: announces 100% completion.
 * - Other state changes: announces `text` once per transition.
 */
export function nextSyncAnnouncement(
  prev: SyncAnnouncementTracker,
  indicator: SyncIndicator,
  lang: 'ar' | 'en',
  text: string | null,
): { next: SyncAnnouncementTracker; announcement: string | null } {
  const { state, percent = 0 } = indicator;

  if (state === 'syncing') {
    const milestone = [...SYNC_MILESTONES].reverse().find((m) => percent >= m) ?? 0;
    if (prev.state !== 'syncing') {
      return {
        next: { state: 'syncing', lastMilestone: milestone },
        announcement:
          milestone > 0
            ? lang === 'ar'
              ? `جارٍ المزامنة ${milestone}%`
              : `Syncing ${milestone}%`
            : lang === 'ar'
              ? 'جارٍ المزامنة'
              : 'Syncing',
      };
    }
    if (milestone > prev.lastMilestone) {
      return {
        next: { state: 'syncing', lastMilestone: milestone },
        announcement: lang === 'ar' ? `جارٍ المزامنة ${milestone}%` : `Syncing ${milestone}%`,
      };
    }
    return { next: prev, announcement: null };
  }

  if (prev.state === 'syncing' && state === 'synced') {
    return {
      next: { state: 'synced', lastMilestone: 0 },
      announcement: lang === 'ar' ? 'تمت المزامنة 100%' : 'Sync complete 100%',
    };
  }

  if (prev.state !== state && state !== 'synced' && text) {
    return {
      next: { state, lastMilestone: 0 },
      announcement: text,
    };
  }

  if (prev.state !== state) {
    return { next: { state, lastMilestone: 0 }, announcement: null };
  }

  return { next: prev, announcement: null };
}

export function countedSyncKey(base: string, count: number, lang: 'ar' | 'en'): string {
  if (lang === 'ar') return count >= 3 && count <= 10 ? `${base}Few` : base;
  return count === 1 ? `${base}One` : base;
}

const PAUSED = {
  auth_required: 'sign_in_required',
  deletion_pending: 'deletion_pending',
  account_deleted: 'account_deleted',
} as const;

/**
 * Sync pauses first (count still shown), then blocked records (need an action), then syncing
 * (only once progress is above 0%, capped at 99% until the run finishes), then pending.
 * `n` = unsynchronized for a pause, blocked for attention, otherwise not yet sent.
 */
export function syncIndicator(
  s: StoreStatus,
  opts?: { isRunning?: boolean; total?: number },
): SyncIndicator {
  if (s.paused) return { state: PAUSED[s.paused], n: s.unsynchronized };
  if (s.blocked > 0) return { state: 'attention', n: s.blocked };
  const remaining = s.pending + s.inFlight;
  const running = opts?.isRunning ?? s.inFlight > 0;
  if (running) {
    if (opts?.total === undefined) {
      if (s.inFlight > 0) return { state: 'syncing', n: remaining };
    } else {
      const percent = computeSyncPercent(opts.total, remaining);
      // Never show 0%: keep the pending banner until at least one op completes (> 0%).
      if (percent > 0) return { state: 'syncing', n: remaining, percent };
    }
  }
  if (remaining === 0) return { state: 'synced', n: 0 };
  // `waiting` = a server retry is scheduled. Never tried (offline from the start: no usable
  // session to send with) reads as offline — quickstart §3.3.
  const offline = s.lastError === null || s.lastError === 'network' || s.lastError === 'timeout';
  return { state: offline ? 'offline_pending' : 'waiting', n: remaining };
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
 * Indicator of the current local account. The engine pushes status and running updates during and
 * after every run, and every store write that can change the status (a local edit, a pause set
 * while stopped) re-reads it shortly after. The slow poll is only a safety net.
 */
const STATUS_POLL_MS = 30_000;
/** Writes that land together (a run confirms one op after another) share one re-read. */
const STATUS_SETTLE_MS = 100;

export function useSyncStatus(): SyncIndicator {
  const store = currentStoreOrNull();
  const queryClient = useQueryClient();
  const userId = store?.userId ?? '';

  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = onStoreStatusChange(userId, () => {
      if (timer !== null) return;
      timer = setTimeout(() => {
        timer = null;
        void queryClient.invalidateQueries({ queryKey: syncStatusKey(userId) });
      }, STATUS_SETTLE_MS);
    });
    return () => {
      off();
      if (timer !== null) clearTimeout(timer);
    };
  }, [userId, queryClient]);

  const { data } = useQuery({
    queryKey: syncStatusKey(userId),
    queryFn: async () => {
      const status = await store!.status();
      const running = queryClient.getQueryData<boolean>(syncRunningKey(userId)) ?? false;
      queryClient.setQueryData<SyncProgressState>(
        syncProgressKey(userId),
        (prev = INITIAL_SYNC_PROGRESS) =>
          nextSyncProgress(prev, status.pending + status.inFlight, running),
      );
      return status;
    },
    enabled: store !== null,
    refetchInterval: STATUS_POLL_MS,
    retry: false, // the store may already be closed by a sign-out
    networkMode: 'always', // local read
  });

  const { data: isRunning = false } = useQuery({
    queryKey: syncRunningKey(userId),
    queryFn: () => syncEngine.isRunning(),
    enabled: store !== null,
    initialData: false,
    networkMode: 'always',
  });

  const { data: progress = INITIAL_SYNC_PROGRESS } = useQuery({
    queryKey: syncProgressKey(userId),
    queryFn: () => INITIAL_SYNC_PROGRESS,
    enabled: false,
    initialData: INITIAL_SYNC_PROGRESS,
    networkMode: 'always',
  });

  if (!data) return { state: 'synced', n: 0 };
  const total = isRunning
    ? progress.active
      ? progress.total
      : data.pending + data.inFlight
    : undefined;
  return syncIndicator(data, { isRunning, total });
}
