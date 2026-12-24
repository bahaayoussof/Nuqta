import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import { FAB_SIZE } from '@/design-system/Fab';
import { radius } from '@/design-system/tokens';

import { SectionTour } from './SectionTour';

type Target = RefObject<ViewInstance | null>;

/**
 * The Home tour: the ليك / عليك summary, recent transactions, add button.
 */
export function HomeTour({
  ready,
  scrollRef,
  summaryRef,
  recentRef,
  addRef,
}: {
  ready: boolean;
  scrollRef: RefObject<ScrollViewInstance | null>;
  summaryRef: Target;
  recentRef: Target;
  addRef: Target;
}) {
  const { t } = useTranslation('home');
  return (
    <SectionTour
      id="home"
      ready={ready}
      scrollRef={scrollRef}
      steps={[
        {
          target: summaryRef,
          title: t('tour.summary.title'),
          body: t('tour.summary.body'),
          scroll: 'top',
        },
        {
          target: recentRef,
          title: t('tour.recent.title'),
          body: t('tour.recent.body'),
          radius: radius.lg, // GroupedRow card corners
          scroll: 'end',
        },
        // Round button: size/2, so the ring is a true circle. Scrolled to the end, where
        // the FAB's bottom padding leaves nothing under it (else a list row shows inside the ring).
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
