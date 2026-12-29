import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { appMark, useColors } from '@/theme/tokens';

/**
 * The app mark as a button's loading state (Zaki, Dec 29: the simple loader,
 * 90-nuqta-loader.gif). The bowl draws from its right end, then empties from that same end; the
 * dot stays still. It is a picture of the mark, so it is never mirrored in right-to-left.
 *
 * Every frame of the bowl is drawn once and shown in turn by opacity: that runs on the native
 * thread, so it keeps moving while JavaScript is busy saving or restoring, with no animation
 * library in the app.
 */
export const LOOP_MS = 1200;
export const FRAMES = 36;

// The mark's bowl: a long clockwise arc from its right end (726.2, 451.3) to its left end
// (335.9, 346.7), radius 215.
const START = { x: 726.2, y: 451.3 };
const END = { x: 335.9, y: 346.7 };
const RADIUS = 215;
const STROKE = 112;
const DOT = { x: 512, y: 330, r: 72 };

/** The centre of the circle the bowl lies on: the one that makes the arc the long way round. */
function bowlCentre() {
  const dx = END.x - START.x;
  const dy = END.y - START.y;
  const chord = Math.hypot(dx, dy);
  const out = Math.sqrt(RADIUS * RADIUS - (chord / 2) ** 2);
  return {
    x: (START.x + END.x) / 2 + (dy / chord) * out,
    y: (START.y + END.y) / 2 - (dx / chord) * out,
  };
}

const CENTRE = bowlCentre();
const degrees = (p: { x: number; y: number }) =>
  (Math.atan2(p.y - CENTRE.y, p.x - CENTRE.x) * 180) / Math.PI;
const FROM = degrees(START);
const SWEEP = (degrees(END) - FROM + 360) % 360;

// A square around the whole mark, its stroke included.
const BOX = 560;
const VIEWBOX = `${CENTRE.x - BOX / 2} ${500 - BOX / 2} ${BOX} ${BOX}`;

const ease = (t: number) => t * t * (3 - 2 * t);

const point = (part: number) => {
  const a = ((FROM + SWEEP * part) * Math.PI) / 180;
  return `${(CENTRE.x + RADIUS * Math.cos(a)).toFixed(1)} ${(CENTRE.y + RADIUS * Math.sin(a)).toFixed(1)}`;
};

/** The piece of the bowl on screen at `t` (0 to 1 of the loop), or null when there is none. */
export function bowlAt(t: number): string | null {
  const head = t < 0.5 ? ease(t * 2) : 1;
  const tail = t < 0.5 ? 0 : ease((t - 0.5) * 2);
  if (head - tail < 0.005) return null;
  const long = SWEEP * (head - tail) > 180 ? 1 : 0;
  return `M ${point(tail)} A ${RADIUS} ${RADIUS} 0 ${long} 1 ${point(head)}`;
}

const PATHS = Array.from({ length: FRAMES }, (_, i) => bowlAt(i / FRAMES));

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
  /** The bowl: the button's text colour. */
  color?: string;
  /** The dot: the mark's green; on a red button, the text colour. */
  dotColor?: string;
}) {
  const colors = useColors();
  const bowl = color ?? colors.textPrimary;
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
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
  }, [progress]);

  // Decorative: the button itself says it is busy.
  return (
    <View
      testID="nuqta-loader"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size} viewBox={VIEWBOX}>
        <Circle cx={DOT.x} cy={DOT.y} r={DOT.r} fill={dotColor} />
      </Svg>
      {PATHS.map((d, i) =>
        d ? (
          <Animated.View
            key={i}
            style={[StyleSheet.absoluteFill, { opacity: frameOpacity(progress, i) }]}
          >
            <Svg width={size} height={size} viewBox={VIEWBOX}>
              <Path d={d} fill="none" stroke={bowl} strokeWidth={STROKE} strokeLinecap="round" />
            </Svg>
          </Animated.View>
        ) : null,
      )}
    </View>
  );
}
