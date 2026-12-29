import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The phone's "remove animations" setting, followed while the app is open. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (!gone) setReduce(value);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      gone = true;
      subscription.remove();
    };
  }, []);
  return reduce;
}
