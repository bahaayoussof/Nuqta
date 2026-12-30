import { BlurView } from 'expo-blur';
import { useEffect, useState, type RefObject } from 'react';
import { PixelRatio, Platform, StyleSheet, View, type ViewInstance } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { spacing, useElevationScheme } from '@/theme/tokens';

/** How far above the bar the tint starts to come in. */
export const GLASS_ABOVE = spacing.space4;
/** The height over which it comes in, to a little below where the blur starts. */
const RAMP = 28;
/** The blur's softness, a Gaussian's sigma in dp, the same on any screen. */
const BLUR_SIGMA_DP = 5.5;
/** The library's own tint over the blur: next to nothing, the colour below does that. */
const BLUR_INTENSITY = 1;
/** Between the page and a card, so that rows fade into it (Zaki, Dec 29). */
const TINT_COLOR = { light: '#F6F8FB', dark: '#0F151F' } as const;
/** Enough to hide where the blur starts, and the grain the library draws over it. */
const TINT = 0.88;
/** Without a blur, nearly solid: rows showing sharp through it would be hard to read. */
const SOLID = 0.97;
/** The share of the tint at each quarter of the ramp: eased, so that no edge shows. */
const EASE = [0, 0.16, 0.5, 0.84, 1];

/** Android blurs from 12 (API 31) up. */
const blurs = () => Platform.OS !== 'android' || Number(Platform.Version) >= 31;

/** Android's radius for that softness: its sigma is 0.577 × radius + 0.5, after the library's ×4. */
const blurReduction = () =>
  BLUR_INTENSITY / ((BLUR_SIGMA_DP * PixelRatio.get() - 0.5) / 0.57735 / 4);

/**
 * expo-blur connects the target after its first draw and does not send the radius again, which
 * leaves the library's default. Changing the intensity a frame later sends it.
 */
function useBlurIntensity(): number {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setConnected(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return connected ? BLUR_INTENSITY : BLUR_INTENSITY + 1;
}

/**
 * The frosted glass behind the docked tab bar (Zaki, Dec 29): no border and no line. A colour
 * fades in from above the bar, and what is behind the tabs is blurred under it. The blur starts
 * where the colour is already nearly full, since a blur cannot fade in. It takes no touches.
 */
export function BarGlass({
  height,
  blurHeight,
  blurTarget,
}: {
  /** The bar's height and `GLASS_ABOVE`. */
  height: number;
  /** From the bottom: up to just above the selected tab's pill. */
  blurHeight: number;
  /** What is under the bar, to be blurred. Without it the glass only tints. */
  blurTarget?: RefObject<ViewInstance | null>;
}) {
  const scheme = useElevationScheme();
  const intensity = useBlurIntensity();
  const tint = blurs() ? TINT : SOLID;

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {blurs() ? (
        <View testID="bar-blur" style={[styles.blur, { height: blurHeight }]}>
          <BlurView
            style={StyleSheet.absoluteFill}
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            tint={scheme === 'dark' ? 'dark' : 'light'}
            intensity={intensity}
            blurReductionFactor={blurReduction()}
          />
        </View>
      ) : null}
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
                stopColor={TINT_COLOR[scheme]}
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
  blur: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
});
