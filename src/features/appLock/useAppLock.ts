import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  authenticate,
  loadAppLock,
  phoneHasScreenLock,
  saveAppLock,
  type AuthOutcome,
} from './appLock';

export const appLockKey = ['appLock'] as const;

/** Read once before the first screen draws (PreferencesGate), so a locked app never flashes. */
export function useAppLock() {
  return useQuery({
    queryKey: appLockKey,
    queryFn: loadAppLock,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}

/**
 * Turning the lock on or off asks for the phone's lock first: on, so nobody turns on a lock they
 * cannot open; off, so whoever holds an open phone cannot quietly remove it. Saved only on 'ok'.
 */
export function useSetAppLock() {
  const queryClient = useQueryClient();
  return useMutation({
    scope: { id: 'appLock' },
    networkMode: 'always',
    mutationFn: async ({ on, prompt }: { on: boolean; prompt: string }): Promise<AuthOutcome> => {
      if (!(await phoneHasScreenLock())) return 'no_screen_lock';
      const outcome = await authenticate(prompt);
      if (outcome === 'ok') await saveAppLock(on);
      return outcome;
    },
    onSuccess: (outcome, { on }) => {
      if (outcome === 'ok') queryClient.setQueryData(appLockKey, on);
    },
  });
}
