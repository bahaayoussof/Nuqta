import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { useWhatsNew } from '@/features/updates/whatsNew';

import { CoachMark, type CoachStep } from './CoachMark';

export type TourId = 'home';
const TOURS: TourId[] = ['home'];

/** One seen flag per tour, e.g. `onboarding.homeTour.v1`; set on done or skip. */
export const tourKey = (id: TourId) => `onboarding.${id}Tour.v1`;
const queryKey = (id: TourId) => ['onboarding', id] as const;

/** `true` once seen. An unreadable store counts as seen: never nag on a storage error. */
export function useTourDone(id: TourId) {
  return useQuery({
    queryKey: queryKey(id),
    queryFn: async () => (await AsyncStorage.getItem(tourKey(id)).catch(() => '1')) !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}

/** Writes the cache first, then the store; a failed write is logged in dev only. */
export function useSetTourDone() {
  const queryClient = useQueryClient();
  return useCallback(
    (id: TourId, done: boolean) => {
      queryClient.setQueryData(queryKey(id), done);
      (done ? AsyncStorage.setItem(tourKey(id), '1') : AsyncStorage.removeItem(tourKey(id))).catch(
        (error) => {
          if (__DEV__) console.warn('tour flag write failed', id, error);
        },
      );
    },
    [queryClient],
  );
}

/** About's "App tour" link: the tour shows again. */
export function useResetTours() {
  const setDone = useSetTourDone();
  return useCallback(() => TOURS.forEach((id) => setDone(id, false)), [setDone]);
}

/**
 * A coach-mark tour, once: shown when its screen is focused and its data has rendered. A step
 * whose target is not rendered is passed as `false` and left out (the dots follow the real count).
 * It waits for the "What's new" sheet to close.
 */
export function SectionTour({
  id,
  ready,
  steps,
  scrollRef,
}: {
  id: TourId;
  ready: boolean;
  steps: (CoachStep | false)[];
  scrollRef?: RefObject<ScrollViewInstance | null>;
}) {
  const { data: done } = useTourDone(id);
  const { data: whatsNew, isPending: whatsNewPending } = useWhatsNew();
  const setDone = useSetTourDone();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  const shown = steps.filter((s): s is CoachStep => s !== false);
  if (!ready || !focused || done !== false || shown.length === 0) return null;
  if (whatsNewPending || whatsNew?.open) return null;
  return <CoachMark steps={shown} scrollRef={scrollRef} onFinish={() => setDone(id, true)} />;
}
