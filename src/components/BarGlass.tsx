import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { spacing, useElevationScheme } from '@/theme/tokens';

/**
 * The height over which the tint comes in, from the bar's top edge down (Zaki, Dec 31: nothing above
 * the bar). It is the bar's top padding, so that the tabs stand on the solid colour.
 */
export const GLASS_RAMP = spacing.space3;
/** Between the page and a card, so that rows fade into it (Zaki, Dec 29). */
const TINT_COLOR = { light: '#F6F8FB', dark: '#0F151F' } as const;
/** Nearly solid: rows showing sharp through it would be hard to read. */
const TINT = 0.97;
/** The share of the tint at each quarter of the ramp: eased, so that no edge shows. */
const EASE = [0, 0.16, 0.5, 0.84, 1];

/**
 * The background of the docked tab bar: no border and no line. A colour fades in from the bar's
 * top edge. It takes no touches. It does not blur what is behind it: drawing the blur again on every
 * frame cost smoothness while screens moved and lists scrolled (Zaki, Dec 30).
 */
export function BarGlass({ height }: { height: number }) {
  const scheme = useElevationScheme();

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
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
                offset={(GLASS_RAMP * i) / (EASE.length - 1) / height}
                stopColor={TINT_COLOR[scheme]}
                stopOpacity={share * TINT}
              />
            ))}
          </LinearGradient>
        </Defs>
        <Rect testID="bar-tint" x="0" y="0" width="100%" height={height} fill="url(#barTint)" />
      </Svg>
    </View>
  );
}
