import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollView, View } from 'react-native';

import { CoachMark, type CoachStep } from './CoachMark';

/** Set once the Home tour is finished or skipped; Settings removes it to replay the tour. */
export const HOME_TOUR_KEY = 'onboarding.homeTour.v1';
const queryKey = ['onboarding', 'homeTour'] as const;

/** `true` once seen. An unreadable store counts as seen: never nag on a storage error. */
export function useHomeTourDone() {
  return useQuery({
    queryKey,
    queryFn: async () => (await AsyncStorage.getItem(HOME_TOUR_KEY).catch(() => '1')) !== null,
    staleTime: Infinity,
    gcTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
}

/** Writes the cache first, then the store; a failed write is logged in dev only. */
export function useSetHomeTourDone() {
  const queryClient = useQueryClient();
  return useCallback(
    (done: boolean) => {
      queryClient.setQueryData(queryKey, done);
      (done
        ? AsyncStorage.setItem(HOME_TOUR_KEY, '1')
        : AsyncStorage.removeItem(HOME_TOUR_KEY)
      ).catch((error) => {
        if (__DEV__) console.warn('homeTour flag write failed', error);
      });
    },
    [queryClient],
  );
}

type Target = RefObject<View | null>;

/**
 * The Home coach-mark tour, once: starts when Home is focused and its data has rendered. Steps:
 * net balance, recent transactions, monthly chart, add button. The chart step is left out when
 * Home draws no chart (no money in the last months).
 */
export function HomeTour({
  ready,
  hasChart,
  scrollRef,
  netRef,
  recentRef,
  chartRef,
  addRef,
}: {
  ready: boolean;
  hasChart: boolean;
  scrollRef: RefObject<ScrollView | null>;
  netRef: Target;
  recentRef: Target;
  chartRef: Target;
  addRef: Target;
}) {
  const { t } = useTranslation('home');
  const { data: done } = useHomeTourDone();
  const setDone = useSetHomeTourDone();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );

  if (!ready || !focused || done !== false) return null;
  const steps: CoachStep[] = [
    { target: netRef, title: t('tour.net.title'), body: t('tour.net.body'), scroll: 'top' },
    {
      target: recentRef,
      title: t('tour.recent.title'),
      body: t('tour.recent.body'),
      scroll: 'end',
    },
    ...(hasChart
      ? [
          {
            target: chartRef,
            title: t('tour.chart.title'),
            body: t('tour.chart.body'),
            scroll: 'top' as const,
          },
        ]
      : []),
    { target: addRef, title: t('tour.add.title'), body: t('tour.add.body') },
  ];
  return <CoachMark steps={steps} scrollRef={scrollRef} onFinish={() => setDone(true)} />;
}
