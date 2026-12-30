// What waits until Home shows its data: the notification setup, so that opening the app does not
// wait for it (Zaki, Dec 30: 1.2.0 opened slowly), and the splash, which goes then.
import { useEffect, useState } from 'react';
import { create } from 'zustand';

/** An app opened somewhere else may never draw Home: the waiting work runs after this. */
export const HOME_WAIT_MS = 5000;

export const useHomeShown = create<{ shown: boolean }>(() => ({ shown: false }));

/** Home calls this once its data is on screen. */
export function markHomeShown(): void {
  if (!useHomeShown.getState().shown) useHomeShown.setState({ shown: true });
}

/** True at the first free moment after Home shows its data, or after `HOME_WAIT_MS`. */
export function useAfterHome(): boolean {
  const shown = useHomeShown((s) => s.shown);
  const [waitedOut, setWaitedOut] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (shown) return;
    const timer = setTimeout(() => setWaitedOut(true), HOME_WAIT_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  useEffect(() => {
    if (!shown && !waitedOut) return;
    // React Native always has requestIdleCallback; Jest does not.
    if (typeof requestIdleCallback !== 'function') {
      const timer = setTimeout(() => setReady(true), 0);
      return () => clearTimeout(timer);
    }
    const handle = requestIdleCallback(() => setReady(true), { timeout: 1000 });
    return () => cancelIdleCallback(handle);
  }, [shown, waitedOut]);

  return ready;
}
