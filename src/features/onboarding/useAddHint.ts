import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

export type AddHintScreen = 'persons' | 'transactions' | 'occasions';

/** One flag per screen, set the first time its add button is tapped. */
export const addHintKey = (screen: AddHintScreen) => `onboarding.${screen}AddHint.v1`;

/**
 * The halo around a list's add button (Zaki, Dec 28): while the list is empty and the button has
 * never been tapped on that screen. `dismiss` goes on the button's press.
 */
export function useAddHint(screen: AddHintScreen, empty: boolean) {
  const queryClient = useQueryClient();
  // An unreadable store counts as tapped: never nag on a storage error.
  const { data: tapped } = useQuery({
    queryKey: ['onboarding', 'addHint', screen],
    queryFn: async () => (await AsyncStorage.getItem(addHintKey(screen)).catch(() => '1')) !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
  const dismiss = useCallback(() => {
    queryClient.setQueryData(['onboarding', 'addHint', screen], true);
    AsyncStorage.setItem(addHintKey(screen), '1').catch((error) => {
      if (__DEV__) console.warn('add hint flag write failed', screen, error);
    });
  }, [queryClient, screen]);
  return { hint: empty && tapped === false, dismiss };
}
