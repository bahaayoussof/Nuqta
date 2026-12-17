import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollView, View } from 'react-native';

import { FAB_SIZE } from '@/design-system/Fab';
import { radius } from '@/design-system/tokens';

import { SectionTour } from './SectionTour';

type Target = RefObject<View | null>;

/**
 * The Home tour: net balance, recent transactions, monthly chart, add button. The chart step is
 * left out when Home draws no chart (no money in the last months).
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
  return (
    <SectionTour
      id="home"
      ready={ready}
      scrollRef={scrollRef}
      steps={[
        { target: netRef, title: t('tour.net.title'), body: t('tour.net.body'), scroll: 'top' },
        {
          target: recentRef,
          title: t('tour.recent.title'),
          body: t('tour.recent.body'),
          radius: radius.lg, // GroupedRow card corners
          scroll: 'end',
        },
        hasChart && {
          target: chartRef,
          title: t('tour.chart.title'),
          body: t('tour.chart.body'),
          radius: radius.xl, // MonthlyBars card corners
          scroll: 'top',
        },
        // Round button: size/2, so the ring is a true circle. Scrolled to the end, where
        // FAB_CLEARANCE leaves nothing under the button (else a list row shows inside the ring).
        {
          target: addRef,
          title: t('tour.add.title'),
          body: t('tour.add.body'),
          radius: FAB_SIZE / 2,
          scroll: 'end',
        },
      ]}
    />
  );
}
