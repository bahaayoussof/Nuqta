import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';

/**
 * Asks before a form with unsaved text is closed (improvement 4): the ✕ and Android's back used to
 * drop everything typed, with no way back. The form reports whether it holds changes
 * (`onDirtyChange`, `useReportDirty`), the screen closes through `close`, and `sheet` goes to
 * `DiscardSheet`. A form with nothing changed closes at once. A save leaves by itself and never
 * asks.
 */
export function useLeaveGuard(leave: () => void) {
  const [dirty, setDirty] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setAsking(true);
      return true;
    });
    return () => sub.remove();
  }, [dirty]);

  return {
    onDirtyChange: useCallback((next: boolean) => {
      setDirty(next);
      if (!next) setAsking(false);
    }, []),
    close: () => (dirty ? setAsking(true) : leave()),
    sheet: {
      visible: asking,
      onStay: () => setAsking(false),
      onDiscard: () => {
        setAsking(false);
        leave();
      },
    },
  };
}

/** For a form: tells its screen whether it holds changes, and that it doesn't once it is gone. */
export function useReportDirty(isDirty: boolean, onDirtyChange?: (dirty: boolean) => void) {
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);
}
