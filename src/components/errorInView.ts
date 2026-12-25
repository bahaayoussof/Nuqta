import { createContext, useContext, useEffect, useRef } from 'react';
import type { ViewInstance } from 'react-native';

/**
 * Saving with a missing or wrong field brings that field and its error into view (phone report,
 * Dec 25: with the keyboard open the error under the name sat above the visible part, so nothing
 * seemed to happen). The form counts its save presses (`SaveAttempts`), each field with an error
 * asks on a new press, and the scroll view around them (`AppScrollView`) scrolls to the first one.
 */

/** How many times the form around was saved: a form's `submitCount`. */
export const SaveAttempts = createContext(0);

/** Set by `AppScrollView`: scrolls a view inside it into sight, when it is not already. */
export const BringIntoView = createContext<((view: ViewInstance) => void) | null>(null);

/**
 * For the view that holds a field and its error. An error from leaving a field never scrolls.
 * `typingHint`: a hint that comes up under the field while it is typed in (a name or number someone
 * already has) is brought into view too, as the keyboard could cover it.
 */
export function useErrorInView(errorText: string | null | undefined, typingHint = false) {
  const attempts = useContext(SaveAttempts);
  const bringIntoView = useContext(BringIntoView);
  const view = useRef<ViewInstance>(null);
  const answered = useRef(attempts);
  const hasError = Boolean(errorText);
  useEffect(() => {
    if (answered.current === attempts) return;
    answered.current = attempts;
    if (hasError && view.current) bringIntoView?.(view.current);
  }, [attempts, hasError, bringIntoView]);
  useEffect(() => {
    if (typingHint && view.current) bringIntoView?.(view.current);
  }, [typingHint, bringIntoView]);
  return view;
}
