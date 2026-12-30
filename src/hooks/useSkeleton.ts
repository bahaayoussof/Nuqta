import { useEffect, useState } from 'react';

/** How long the debug flag keeps a screen loading. */
export const SKELETON_TEST_MS = 3000;

/**
 * Debug builds only: `EXPO_PUBLIC_TEST_SKELETON=1` keeps every screen that has a skeleton loading
 * for 3 seconds after it opens, since a read from the phone is too fast to look at. Read on each
 * mount, so tests can set it.
 */
const testHoldMs = () =>
  __DEV__ && process.env.EXPO_PUBLIC_TEST_SKELETON === '1' ? SKELETON_TEST_MS : 0;

/** Whether a screen still draws its skeleton: while its first read runs (and the debug hold). */
export function useSkeleton(dataLoading: boolean): boolean {
  const [holdMs] = useState(testHoldMs);
  const [held, setHeld] = useState(holdMs > 0);
  useEffect(() => {
    if (holdMs === 0) return;
    const timer = setTimeout(() => setHeld(false), holdMs);
    return () => clearTimeout(timer);
  }, [holdMs]);
  return dataLoading || held;
}
