import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

/** How often Home's "Link account" line was closed with its ×, and when it last was. */
export const LINK_STRIP_KEY = 'onboarding.linkStripClosed.v1';

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_LINK_STRIP_MINUTES=1` makes the 30 days before the line
 * comes back one minute, so that its return can be looked at.
 */
const testMinutes = __DEV__ ? Number(process.env.EXPO_PUBLIC_TEST_LINK_STRIP_MINUTES) : NaN;
export const LINK_STRIP_RETURN_MS =
  testMinutes > 0 ? testMinutes * 60_000 : 30 * 24 * 60 * 60 * 1000;

type Closed = { times: number; at: number };
const NEVER: Closed = { times: 0, at: 0 };
const FOR_GOOD: Closed = { times: 2, at: 0 };

/** An unreadable store counts as closed for good: never nag on a storage error. */
async function read(): Promise<Closed> {
  try {
    const raw = await AsyncStorage.getItem(LINK_STRIP_KEY);
    if (raw === null) return NEVER;
    const { times, at } = JSON.parse(raw) as Closed;
    return Number.isFinite(times) && Number.isFinite(at) ? { times, at } : FOR_GOOD;
  } catch {
    return FOR_GOOD;
  }
}

const queryKey = ['onboarding', 'linkStrip'] as const;

/**
 * The × on Home's "Link account" line (Zaki, Dec 30): it hides the line, which comes back once,
 * 30 days later; closed a second time, it never does. The Account screen keeps the linking.
 */
export function useLinkStripClose() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey,
    queryFn: read,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
  // Home stays mounted: the days are counted again each time it, or the app, comes back.
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') setNow(Date.now());
      });
      return () => sub.remove();
    }, []),
  );

  const close = useCallback(() => {
    const next = { times: (data?.times ?? 0) + 1, at: Date.now() };
    queryClient.setQueryData(queryKey, next);
    AsyncStorage.setItem(LINK_STRIP_KEY, JSON.stringify(next)).catch((error) => {
      if (__DEV__) console.warn('link line close write failed', error);
    });
  }, [data, queryClient]);

  // Not read yet counts as closed, so a closed line never flashes on the screen.
  const closed =
    !data || data.times >= 2 || (data.times === 1 && now - data.at < LINK_STRIP_RETURN_MS);
  return { closed, close };
}
