import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';

import { formatNumber } from '@/lib/money';
import {
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

import { useCentredLabel, useCentredNumber } from './opticalCentring';

const PADDING_Y = 3;

/**
 * A list's title with how many it holds in a small badge beside it (Zaki, Dec 24); no badge for
 * none. The badge looks like the search and sort buttons at the other end of the row (`SortButton`):
 * their fill, border and rounded square.
 */
export function CountedTitle({ title, count }: { title: string; count: number }) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();
  const { typography } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  const { fontSize, lineHeight } = typography.caption;
  const centred = useCentredNumber(fontSize);
  // Beside the badge and the buttons; the size is `styles.title`'s.
  const centredTitle = useCentredLabel(15);
  const number = formatNumber(count, i18n.language === 'en' ? 'en' : 'ar');
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={count > 0 ? `${title}, ${number}` : title}
      style={styles.row}
    >
      <Text
        style={[styles.title, centredTitle, { color: isDark ? '#F4F7FB' : colors.textPrimary }]}
      >
        {title}
      </Text>
      {count > 0 ? (
        <View
          style={[
            styles.badge,
            {
              // As wide as it is high, at any text size.
              minWidth: lineHeight * fontScale + 2 * (PADDING_Y + hairlineWidth),
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.045)' : colors.surface,
              borderColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.borderDefault,
            },
          ]}
        >
          <Text style={[styles.count, { color: colors.textMuted }, centred]}>{number}</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  title: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '500',
    lineHeight: 22,
  },
  // The buttons are 32 with corners of 10: about the same share of this one's 24.
  badge: {
    alignItems: 'center',
    borderWidth: hairlineWidth,
    borderRadius: radius.DEFAULT,
    paddingHorizontal: 6,
    paddingVertical: PADDING_Y,
  },
  count: {
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    fontVariant: ['tabular-nums'],
  },
}));
