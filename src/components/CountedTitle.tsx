import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { formatNumber } from '@/lib/money';
import {
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/**
 * A list's title with how many it holds in a small grey pill beside it (Zaki, Dec 24); no pill for
 * none. The pill has the look of the round sort button at the other end of the row.
 */
export function CountedTitle({ title, count }: { title: string; count: number }) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { i18n } = useTranslation();
  const number = formatNumber(count, i18n.language === 'en' ? 'en' : 'ar');
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel={count > 0 ? `${title}, ${number}` : title}
      style={styles.row}
    >
      <Text style={[styles.title, { color: isDark ? '#F4F7FB' : colors.textPrimary }]}>
        {title}
      </Text>
      {count > 0 ? (
        <View
          style={[
            styles.pill,
            { backgroundColor: colors.surface, borderColor: colors.borderDefault },
          ]}
        >
          <Text style={[styles.count, { color: colors.textMuted }]}>{number}</Text>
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
  // At least as wide as it is high, so one digit sits in a circle; grows with the digits and the
  // phone's text size.
  pill: {
    minWidth: 24,
    alignItems: 'center',
    borderWidth: hairlineWidth,
    borderRadius: radius.full,
    paddingHorizontal: spacing.space2,
    paddingVertical: 3,
  },
  count: {
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    fontVariant: ['tabular-nums'],
  },
}));
