import { useTranslation } from 'react-i18next';
import { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { FillSvg } from '@/components/FillSvg';
import { useColors, useElevationScheme } from '@/theme/tokens';

/**
 * The card's gradient, a CSS 158deg one, (0.313, 0.036) to (0.687, 0.964) of the card, as points of
 * a card this wide and high. Fractions of the card itself would stretch it when the card grows.
 */
export function gradientAcross(width: number, height: number) {
  const x1 = 0.313 * width;
  const y1 = 0.036 * height;
  const [dx, dy] = [0.687 - 0.313, 0.964 - 0.036];
  // How fast the colour changes along x and y; the end is one full step from the start.
  const step = dx * dx + dy * dy;
  const [ax, ay] = [dx / (step * width), dy / (step * height)];
  const length = ax * ax + ay * ay;
  return { x1, y1, x2: x1 + ax / length, y2: y1 + ay / length };
}

/**
 * What an occasion's hero is drawn on, on its own page and at the top of the list: the gradient
 * over `width` × `height`, and in dark a soft glow in the top start corner.
 */
export function OccasionHeroBackground({ width, height }: { width: number; height: number }) {
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();
  const glowCx = i18n.dir() === 'rtl' ? 90 : width - 90;
  const glowColor = '#93A2B8';

  return (
    <FillSvg>
      <Defs>
        <LinearGradient
          id="occasionHeroBg"
          gradientUnits="userSpaceOnUse"
          {...gradientAcross(width, height)}
        >
          {isDark
            ? [
                <Stop key="0" offset="0" stopColor="#1E2A3C" />,
                <Stop key="0.45" offset="0.45" stopColor="#17212E" />,
                <Stop key="1" offset="1" stopColor="#121A24" />,
              ]
            : [
                <Stop key="0" offset="0" stopColor={colors.heroStart} />,
                <Stop key="1" offset="1" stopColor={colors.heroEnd} />,
              ]}
        </LinearGradient>
        {isDark ? (
          <RadialGradient
            id="occasionHeroGlow"
            cx={glowCx}
            cy={35}
            rx={150}
            ry={125}
            gradientUnits="userSpaceOnUse"
          >
            <Stop offset="0" stopColor={glowColor} stopOpacity={0.18} />
            <Stop offset="0.68" stopColor={glowColor} stopOpacity={0} />
            <Stop offset="1" stopColor={glowColor} stopOpacity={0} />
          </RadialGradient>
        ) : null}
      </Defs>
      <Rect width="100%" height="100%" fill="url(#occasionHeroBg)" />
      {isDark ? <Rect width="100%" height="100%" fill="url(#occasionHeroGlow)" /> : null}
    </FillSvg>
  );
}

/** The colours of the words on it. */
export function useOccasionHeroText() {
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  return {
    strong: isDark ? '#F4F7FB' : colors.textPrimary,
    muted: isDark ? '#78859A' : colors.textSecondary,
  };
}
