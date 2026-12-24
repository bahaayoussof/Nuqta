import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance, ViewInstance } from 'react-native';

import { tabBarRef } from '@/components/BottomNavigation';
import { FAB_SIZE } from '@/components/Fab';
import { radius } from '@/theme/tokens';

import { SectionTour } from './SectionTour';

type Target = RefObject<ViewInstance | null>;

/**
 * The app's one tour, on Home (Zaki, Dec 28, in place of a tour on each tab): the ليك / عليك
 * summary, the add button, then the tabs.
 */
export function HomeTour({
  ready,
  scrollRef,
  summaryRef,
  addRef,
}: {
  ready: boolean;
  scrollRef: RefObject<ScrollViewInstance | null>;
  summaryRef: Target;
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
        // Round button: size/2, so the ring is a true circle. Scrolled to the end, where
        // the FAB's bottom padding leaves nothing under it (else a list row shows inside the ring).
        {
          target: addRef,
          title: t('tour.add.title'),
          body: t('tour.add.body'),
          radius: FAB_SIZE / 2,
          scroll: 'end',
        },
        {
          target: tabBarRef,
          title: t('tour.nav.title'),
          body: t('tour.nav.body'),
          radius: radius.lg,
        },
      ]}
    />
  );
}
