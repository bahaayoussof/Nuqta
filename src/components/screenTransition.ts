import { Easing, type Animated } from 'react-native';

/** Done before the tab bar's pill arrives (Zaki, Dec 29 and 30: quick). */
export const SCREEN_SLIDE_MS = 250;

/**
 * How one tab's screen gives way to another: side by side, the new one pushes the old one out from
 * its tab's side, the way the pill goes. Both stay solid, so neither shows through the other (Zaki,
 * Dec 31: the cross-fade before read as a flicker, above all in the light theme), and there is no
 * moment with neither of them, which read as a blink (Dec 29).
 *
 * "Remove animations" keeps the same styles and takes no time, not `animation: 'none'`: the setting
 * is read after the first frame, and taking a screen's animated style away after that left the
 * People tab blank (Dec 29).
 */
export function screenTransition(reduceMotion: boolean, rtl: boolean, width: number) {
  // A later tab is to the right in English and to the left in Arabic.
  const side = (rtl ? -1 : 1) * width;
  return {
    transitionSpec: {
      animation: 'timing' as const,
      config: {
        duration: reduceMotion ? 0 : SCREEN_SLIDE_MS,
        easing: Easing.inOut(Easing.sin),
      },
    },
    // `progress` is 0 for the screen shown, -1 for an earlier tab's and 1 for a later one's.
    sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => ({
      sceneStyle: {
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
