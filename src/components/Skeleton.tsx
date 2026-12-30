import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { skeletonBone, skeletonShine, useElevationScheme } from '@/theme/tokens';

/** The band of light: its width, how long one pass takes, and how much it leans. */
const BAND = 140;
const PASS_MS = 1300;
const LEAN = 0.128;
/** How strong the light is across the band, from one edge to the other. */
const STOPS = [0, 0.5, 1, 0.5, 0];

/**
 * The part of the passing light that falls on the bone at `at`, in the reading direction.
 *
 * Each bone runs its own loop and takes its place in the pass from the time of day, so they all show
 * one light, and it carries on where it was when the screen shown while the store opens hands over
 * to Home. (One shared value would stop when the last bone leaves it, and stay stopped.)
 */
function Shine({ at, height }: { at: { x: number; y: number }; height: number }) {
  const scheme = useElevationScheme();
  const { i18n } = useTranslation();
  const screen = useWindowDimensions();
  const { color, opacity } = skeletonShine[scheme];
  const [clock] = useState(() => new Animated.Value(0));
  const [phase] = useState(() =>
    Math.min(0.998, Math.max(0.002, (Date.now() % PASS_MS) / PASS_MS)),
  );
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(clock, {
        toValue: 1,
        duration: PASS_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [clock]);
  // Where the band's centre starts and ends on the screen, just past its two edges.
  const past = BAND / 2 + 20;
  const [from, to] =
    i18n.dir() === 'rtl' ? [screen.width + past, -past] : [-past, screen.width + past];
  // A bone measured while its page slides in is a screen's width off.
  const x = ((at.x % screen.width) + screen.width) % screen.width;
  const shift = (screen.height / 2 - at.y) * LEAN - BAND / 2 - x;
  const start = from + shift;
  const end = to + shift;
  const now = start + phase * (end - start);
  return (
    // Laid out left to right whatever the phone's language: the band is moved by `translateX`,
    // which is never mirrored.
    <View style={[StyleSheet.absoluteFill, styles.track]} pointerEvents="none">
      <Animated.View
        testID="bone-shine"
        style={[
          styles.band,
          {
            transform: [
              {
                translateX: clock.interpolate({
                  inputRange: [0, 1 - phase, 1 - phase + 0.001, 1],
                  outputRange: [now, end, start, now],
                }),
              },
            ],
          },
        ]}
      >
        <Svg width={BAND} height={height} accessible={false}>
          <Defs>
            <LinearGradient id="shine" x1="0" y1="0" x2="1" y2="0">
              {STOPS.map((strength, i) => (
                <Stop
                  key={i}
                  offset={i / (STOPS.length - 1)}
                  stopColor={color}
                  stopOpacity={strength * opacity}
                />
              ))}
            </LinearGradient>
          </Defs>
          <Rect width={BAND} height={height} fill="url(#shine)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * A grey shape where a piece of data will be. `line` is the line height of the text it stands for,
 * so the page does not move when the data arrives. A light sweeps across the bones, unless the
 * phone's "remove animations" setting is on.
 */
export function Bone({
  width,
  height,
  line,
  radius = height / 2,
  style,
}: {
  width: number;
  height: number;
  line?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const scheme = useElevationScheme();
  const still = useReduceMotion();
  const ref = useRef<ViewInstance>(null);
  // Where the bone is on the screen: its share of the one light depends on it.
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const place = () => {
    const found = (x: number, y: number) =>
      setAt((was) => (was && was.x === x && was.y === y ? was : { x, y }));
    if (ref.current?.measureInWindow) ref.current.measureInWindow(found);
    else found(0, 0);
  };
  const bone = (
    <View
      ref={ref}
      testID="bone"
      onLayout={place}
      style={[
        {
          width,
          height,
          maxWidth: '100%',
          overflow: 'hidden',
          borderRadius: radius,
          backgroundColor: skeletonBone[scheme],
        },
        style,
      ]}
    >
      {!still && at ? <Shine at={at} height={height} /> : null}
    </View>
  );
  return line ? <View style={{ height: line, justifyContent: 'center' }}>{bone}</View> : bone;
}

/** The placeholder rows or cards of a list, read out as one "loading". */
export function SkeletonGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation('common');
  return (
    <View
      testID="skeleton"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('loading')}
      style={style}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { direction: 'ltr' },
  band: { position: 'absolute', top: 0, bottom: 0, start: 0, width: BAND },
});
