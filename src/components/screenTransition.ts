import { Easing, type Animated } from 'react-native';

export const SCREEN_FADE_MS = 240;

/**
 * How one tab's screen gives way to another (Zaki, Dec 29: smoother): a short, soft fade through
 * the background, the old screen gone before the new one is much there, so two lists are never read
 * on top of each other. Nothing moves, so what measures a screen's parts (the Home tour) is not
 * thrown off. With "remove animations", the screens just change.
 */
export function screenTransition(reduceMotion: boolean) {
  if (reduceMotion) {
    return {
      animation: 'none' as const,
      transitionSpec: undefined,
      sceneStyleInterpolator: undefined,
    };
  }
  return {
    transitionSpec: {
      animation: 'timing' as const,
      config: { duration: SCREEN_FADE_MS, easing: Easing.inOut(Easing.quad) },
    },
    // `progress` is 0 for the screen shown, -1 or 1 for the others.
    sceneStyleInterpolator: ({ current }: { current: { progress: Animated.Value } }) => ({
      sceneStyle: {
        opacity: current.progress.interpolate({
          inputRange: [-1, -0.6, 0, 0.6, 1],
          outputRange: [0, 0, 1, 0, 0],
        }),
      },
    }),
  };
}
