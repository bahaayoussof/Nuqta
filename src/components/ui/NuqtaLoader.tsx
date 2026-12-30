import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { appMark, useColors } from '@/theme/tokens';

/**
 * A button's loading state (Zaki, Dec 30: option 3 of 184-button-loaders-v2.gif). An arc turns
 * round the mark's green dot, stretching and gathering as it goes; it is thin at its tail and
 * thick at its head, and the dot swells as the arc gets short. It is a picture, so it is never
 * mirrored in right-to-left. With the phone's animations removed it is one still frame.
 *
 * Every frame is drawn once and shown in turn by opacity: that runs on the native thread, so it
 * keeps moving while JavaScript is busy saving or restoring, with no animation library in the app.
 */
export const LOOP_MS = 1200;
export const FRAMES = 60;

/** The size on a full-height button; small buttons and rows keep the default. */
export const BUTTON_LOADER = 30;

// Everything is drawn in a square 100 across, centred on 0.
const VIEWBOX = '-50 -50 100 100';
const RADIUS = 39;
const TAIL_WIDTH = 7.5;
const HEAD_WIDTH = 15;
const DOT_SMALL = 9.5;
const DOT_BIG = 16.5;

// Degrees. In one loop the arc goes all the way round: `STRETCH` of it by the head running on and
// the tail catching up, the rest by both drifting together.
const SHORTEST = 26;
const STRETCH = 252;
const DRIFT = 360 - STRETCH;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The arc at `t` (0 to 1 of the loop), in degrees clockwise from three o'clock. */
export function arcAt(t: number): { tail: number; head: number } {
  const base = DRIFT * t - 90;
  return {
    tail: base + STRETCH * ease(span(t, 0.42, 1)),
    head: base + SHORTEST + STRETCH * ease(span(t, 0, 0.55)),
  };
}

/** The dot's radius beside an arc from `tail` to `head`: biggest when the arc is shortest. */
export function dotRadius(tail: number, head: number): number {
  return DOT_BIG + (DOT_SMALL - DOT_BIG) * clamp((head - tail - SHORTEST) / STRETCH);
}

/** The outline of the tapered, round-ended arc from `tail` to `head`, to be filled. */
export function arcPath(tail: number, head: number): string {
  const steps = Math.max(2, Math.ceil((head - tail) / 8));
  const outer: string[] = [];
  const inner: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const along = i / steps;
    const half = (TAIL_WIDTH + (HEAD_WIDTH - TAIL_WIDTH) * along ** 0.7) / 2;
    const a = ((tail + (head - tail) * along) * Math.PI) / 180;
    const at = (r: number) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
    outer.push(at(RADIUS + half));
    inner.unshift(at(RADIUS - half));
  }
  const cap = (width: number, to: string) => `A ${width / 2} ${width / 2} 0 0 1 ${to}`;
  return [
    `M ${outer[0]} L ${outer.slice(1).join(' L ')}`,
    cap(HEAD_WIDTH, inner[0]!),
    `L ${inner.slice(1).join(' L ')}`,
    cap(TAIL_WIDTH, outer[0]!),
    'Z',
  ].join(' ');
}

const shape = (tail: number, head: number) => ({
  d: arcPath(tail, head),
  r: dotRadius(tail, head),
});

const SHAPES = Array.from({ length: FRAMES }, (_, i) => {
  const { tail, head } = arcAt(i / FRAMES);
  return shape(tail, head);
});

/** Without movement: a long arc, open at the top. */
const STILL = shape(-55, 235);

/** Frame `i` is opaque for its own 1/FRAMES of the loop and clear for the rest. */
function frameOpacity(progress: Animated.Value, i: number) {
  const edge = 0.0001;
  const from = i / FRAMES;
  const to = (i + 1) / FRAMES;
  return progress.interpolate({
    inputRange: [from - edge, from, to - edge, to],
    outputRange: [0, 1, 1, 0],
    extrapolate: 'clamp',
  });
}

export function NuqtaLoader({
  size = 24,
  color,
  dotColor = appMark.dotTo,
}: {
  size?: number;
  /** The arc: the button's text colour. */
  color?: string;
  /** The dot: the mark's green; on a red button, the text colour. */
  dotColor?: string;
}) {
  const colors = useColors();
  const arc = color ?? colors.textPrimary;
  const still = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: LOOP_MS,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, still]);

  const draw = ({ d, r }: { d: string; r: number }) => (
    <Svg width={size} height={size} viewBox={VIEWBOX}>
      <Path d={d} fill={arc} />
      <Circle cx={0} cy={0} r={r} fill={dotColor} />
    </Svg>
  );

  // Decorative: the button itself says it is busy.
  return (
    <View
      testID="nuqta-loader"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      {still
        ? draw(STILL)
        : SHAPES.map((frame, i) => (
            <Animated.View
              key={i}
              style={[StyleSheet.absoluteFill, { opacity: frameOpacity(progress, i) }]}
            >
              {draw(frame)}
            </Animated.View>
          ))}
    </View>
  );
}
