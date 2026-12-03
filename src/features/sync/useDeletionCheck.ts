import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { deletionStatus } from '@/services/auth/authRepository';
import {
  currentStoreOrNull,
  reconcilePendingDeletions,
  type ReconcileOutcome,
} from '@/services/local/accountStore';

import { accountStoreKey } from './useAccountStore';

/** One-time dialogs of a deletion outcome for the current account (contracts/ui-states.md). */
export const useDeletionNotices = create<{
  confirmed: boolean;
  notCompleted: boolean;
  set: (next: { confirmed?: boolean; notCompleted?: boolean }) => void;
}>((set) => ({ confirmed: false, notCompleted: false, set: (next) => set(next) }));

/** T063. Returns the current account's outcome (`null`: it has no deletion to ask about). */
export async function checkDeletion(queryClient: QueryClient): Promise<ReconcileOutcome | null> {
  const userId = currentStoreOrNull()?.userId;
  const results = await reconcilePendingDeletions(({ requestId, secret }) =>
    deletionStatus(requestId, secret),
  );
  const outcome = results.find((r) => r.userId === userId)?.outcome ?? null;
  if (outcome === 'completed') useDeletionNotices.getState().set({ confirmed: true });
  if (outcome === 'not_completed') {
    useDeletionNotices.getState().set({ notCompleted: true });
    // The delete stopped the engine: a fresh store load starts it again with all queued changes.
    await queryClient.invalidateQueries({ queryKey: accountStoreKey(userId ?? null) });
  }
  return outcome;
}

/** Status check when the app opens and on every return to the foreground (T063). */
export function useDeletionCheck(ready: boolean) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!ready) return;
    const run = () => void checkDeletion(queryClient).catch(() => undefined);
    run();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') run();
    });
    return () => sub.remove();
  }, [queryClient, ready]);
}
