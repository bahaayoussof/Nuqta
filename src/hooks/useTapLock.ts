import { useMemo, useRef } from 'react';

/**
 * Lets one save run per tap sequence (audit Dec 24, #6). `isPending` is not enough: it is read from
 * the last render, so a second quick tap came before it turned true — or after it turned false,
 * because a local save takes a few milliseconds — and saved the same thing twice.
 *
 * `run` ignores a tap while an earlier one holds the lock. The lock is released only by `release`:
 * when the save fails, or when a form that stays on screen is opened again. After a success the
 * screen is closing, so it stays locked.
 */
export function useTapLock() {
  const locked = useRef(false);
  return useMemo(
    () => ({
      run(save: () => void) {
        if (locked.current) return;
        locked.current = true;
        save();
      },
      release() {
        locked.current = false;
      },
    }),
    [],
  );
}
