import { Easing, type Animated } from 'react-native';

/** As long as the pill's slide, so that the bar and the screen move as one. */
export const SCREEN_FADE_MS = 260;
/** How far to the side a screen starts from as it comes in. */
export const SCREEN_SLIDE = 24;

/**
 * How one tab's screen gives way to another (Zaki, Dec 29: smooth): the two cross-fade while they
 * move a little to the chosen tab's side. There is no moment with neither of them, which read as a
 * blink. With "remove animations", the screens just change.
 */
export function screenTransition(reduceMotion: boolean, rtl: boolean) {
  if (reduceMotion) {
    return {
      animation: 'none' as const,
      transitionSpec: undefined,
      sceneStyleInterpolator: undefined,
    };
  }
  // A later tab is to the right in English and to the left in Arabic.
  const side = rtl ? -SCREEN_SLIDE : SCREEN_SLIDE;
  return {
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: SCREEN_FADE_MS, easing: Easing.out(Easing.cubic) },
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
