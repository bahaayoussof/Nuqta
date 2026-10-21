import { useMutationState, useQueryClient, type MutationKey } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';

/** Approved 2026-10-20 for the Persons toasts only; the shared Toast defines no timing. */
const TOAST_MS = 3000;

/**
 * Whether a finished mutation's success toast should show on this screen (e.g. "تم حفظ الشخص"
 * after returning from a save). True while the successful mutation is in the cache; it is
 * forgotten after TOAST_MS, or when the user leaves this screen.
 */
export function useMutationToast(mutationKey: MutationKey): boolean {
  const queryClient = useQueryClient();
  const done = useMutationState({
    filters: { mutationKey, status: 'success' },
    select: (mutation) => mutation.state.submittedAt,
  });
  const forget = useCallback(() => {
    const cache = queryClient.getMutationCache();
    for (const finished of cache.findAll({ mutationKey, status: 'success' })) {
      cache.remove(finished);
    }
  }, [queryClient, mutationKey]);
  useFocusEffect(useCallback(() => forget, [forget]));
  const last = done.at(-1);
  useEffect(() => {
    if (last === undefined) return;
    const timer = setTimeout(forget, TOAST_MS);
    return () => clearTimeout(timer);
  }, [last, forget]);
  return done.length > 0;
}
