import { useCallback, useEffect, useState } from 'react';

/** Approved 2026-10-20 for the Persons toasts; reused by every screen-local toast. */
export const TOAST_MS = 3000;

/** A flag that turns itself off `TOAST_MS` after the last `show()` — for screen-local toasts. */
export function useTimedFlag(): [boolean, () => void] {
  const [shownAt, setShownAt] = useState<number | null>(null);
  useEffect(() => {
    if (shownAt === null) return;
    const timer = setTimeout(() => setShownAt(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [shownAt]);
  const show = useCallback(() => setShownAt(Date.now()), []);
  return [shownAt !== null, show];
}
