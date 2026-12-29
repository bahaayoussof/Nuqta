import { BlurView } from 'expo-blur';
import { useEffect, useState, type RefObject } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { spacing, useColors, useElevationScheme } from '@/theme/tokens';

/** How far above the bar the glass starts to come in. */
export const GLASS_ABOVE = spacing.space6;
/** The height over which it comes in: from `GLASS_ABOVE` over the bar to a little inside it. */
const RAMP = 36;
/**
 * The blur, in steps down the ramp and then in full: a phone's blur has one strength per view, so
 * a soft start takes a few. `sigma` is the softness in dp, the same on any screen; `intensity` is
 * the library's own tint, which comes in with it (about 8% at 10).
 */
const STEPS = [
  { sigma: 1.2, intensity: 1 },
  { sigma: 2.6, intensity: 3 },
  { sigma: 4, intensity: 6 },
  { sigma: 5.5, intensity: 10 },
];
/** The tint over the blur; with the blur's own it makes about 55% (Zaki, Dec 29). */
const TINT = 0.5;
/** Without a blur, nearly solid: rows showing sharp through it would be hard to read. */
const SOLID = 0.97;
/** The share of the tint at each quarter of the ramp: eased, so that no edge shows. */
const EASE = [0, 0.16, 0.5, 0.84, 1];

/** Android blurs from 12 (API 31) up. */
const blurs = () => Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/** Android's radius for a softness: its sigma is 0.577 × radius + 0.5, after the library's ×4. */
const blurReduction = ({ sigma, intensity }: { sigma: number; intensity: number }) =>
  intensity / ((sigma * PixelRatio.get() - 0.5) / 0.57735 / 4);

/**
 * expo-blur connects the target after its first draw and does not send the radius again, which
 * leaves the library's default. Changing the intensity a frame later sends it.
 */
function useConnected(): boolean {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setConnected(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return connected;
}

/**
 * The frosted glass behind the docked tab bar (Zaki, Dec 29): no border and no line. The blur and
 * the tint come in softly from above the bar. It takes no touches.
 */
export function BarGlass({
  height,
  blurTarget,
}: {
  /** The bar's height and `GLASS_ABOVE`. */
  height: number;
  /** What is under the bar, to be blurred. Without it the glass only tints. */
  blurTarget?: RefObject<ViewInstance | null>;
}) {
  const colors = useColors();
  const scheme = useElevationScheme();
  const connected = useConnected();
  const step = RAMP / (STEPS.length - 1);
  const tint = blurs() ? TINT : SOLID;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {blurs()
        ? STEPS.map((blur, i) => {
            const last = i === STEPS.length - 1;
            // The blur is drawn past its strip and cut there, so that its own edges do not show.
            const bleed = Math.ceil(blur.sigma * 2);
            return (
              <View
                key={blur.sigma}
                testID="bar-blur"
                style={[
                  styles.strip,
                  // A point over its neighbour, so that rounding leaves no gap between them.
                  last ? { top: i * step, bottom: 0 } : { top: i * step, height: step + 1 },
                ]}
              >
                <BlurView
                  style={[styles.blur, { top: -bleed, bottom: last ? 0 : -bleed }]}
                  blurTarget={blurTarget}
                  blurMethod="dimezisBlurViewSdk31Plus"
                  tint={scheme === 'dark' ? 'dark' : 'light'}
                  intensity={connected ? blur.intensity : blur.intensity + 1}
                  blurReductionFactor={blurReduction(blur)}
                />
              </View>
            );
          })
        : null}
      <Svg width="100%" height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient
            id="barTint"
            x1="0"
            y1="0"
            x2="0"
            y2={height}
            gradientUnits="userSpaceOnUse"
          >
            {EASE.map((share, i) => (
              <Stop
                key={share}
                offset={(RAMP * i) / (EASE.length - 1) / height}
                stopColor={colors.surface}
                stopOpacity={share * tint}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect testID="bar-tint" x="0" y="0" width="100%" height={height} fill="url(#barTint)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', left: 0, right: 0, overflow: 'hidden' },
  blur: { position: 'absolute', left: 0, right: 0 },
});
