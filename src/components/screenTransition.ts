import { Easing, type Animated } from 'react-native';

/** Done before the tab bar's pill arrives (Zaki, Dec 29: the quick one). */
export const SCREEN_FADE_MS = 310;
/** How far to the side a screen starts from as it comes in, as a share of the screen's width. */
export const SCREEN_SLIDE = 0.25;

/**
 * How one tab's screen gives way to another (Zaki, Dec 29): the two cross-fade while they slide the
 * way the pill goes, the new one coming from its tab's side. There is no moment with neither of
 * them, which read as a blink. With "remove animations", the screens just change.
 */
export function screenTransition(reduceMotion: boolean, rtl: boolean, width: number) {
  if (reduceMotion) {
    return {
      animation: 'none' as const,
      transitionSpec: undefined,
      sceneStyleInterpolator: undefined,
    };
  }
  // A later tab is to the right in English and to the left in Arabic.
  const side = (rtl ? -1 : 1) * Math.round(width * SCREEN_SLIDE);
  return {
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: SCREEN_FADE_MS, easing: Easing.inOut(Easing.sin) },
    },
    // `progress` is 0 for the screen shown, -1 for an earlier tab's and 1 for a later one's.
    sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => ({
      sceneStyle: {
        opacity: current.progress.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [0, 1, 0],
        }),
        transform: [
          {
            translateX: current.progress.interpolate({
              inputRange: [-1, 0, 1],
              outputRange: [-side, 0, side],
            }),
          },
        ],
      },
    }),
  };
}
