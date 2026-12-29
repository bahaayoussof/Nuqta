import { useEffect, useState } from 'react';

/** A load shorter than this shows no skeleton, so a normal open does not flash one. */
export const SKELETON_DELAY_MS = 200;

/** How long the debug flag keeps a screen loading. */
export const SKELETON_TEST_MS = 3000;

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_SKELETON=1` keeps every screen that has a skeleton loading
 * for 3 seconds after it opens, since a read from the phone is too fast to look at. Read on each
 * mount, so tests can set it.
 */
const testHoldMs = () =>
  __DEV__ && process.env.EXPO_PUBLIC_TEST_SKELETON === '1' ? SKELETON_TEST_MS : 0;

/**
 * A screen's first load. `loading` picks the skeleton's layout over the content; `shown` says
 * whether its bones are drawn yet.
 */
export function useSkeleton(dataLoading: boolean): { loading: boolean; shown: boolean } {
  const [holdMs] = useState(testHoldMs);
  const [held, setHeld] = useState(holdMs > 0);
  useEffect(() => {
    if (holdMs === 0) return;
    const timer = setTimeout(() => setHeld(false), holdMs);
    return () => clearTimeout(timer);
  }, [holdMs]);
  const loading = dataLoading || held;

  const [late, setLate] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setLate(true), SKELETON_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [loading]);

  return { loading, shown: loading && late };
}
