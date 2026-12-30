import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';

import { HeroBackground, useHeroText } from '@/components/HeroBackground';
import { Icon, type IconName } from '@/components/Icon';
import { Bone } from '@/components/Skeleton';
import { formatAmount } from '@/lib/money';
import { createStyles, icon, radius, spacing, useColors, useElevationScheme } from '@/theme/tokens';

import { OccasionCaption } from '@/components/OccasionCaption';

export interface OccasionListHeroProps {
  /** Why this one is on top: the next occasion, or the latest. */
  label: string;
  title: string;
  type: string;
  date: string | null;
  icon: IconName;
  totalMinor: bigint;
  count: number;
  /** The count in words. */
  countLabel: string;
  onPress: () => void;
}

/**
 * The occasion at the top of the Occasions tab (Zaki's drawing 8, Dec 25): on the background of its
 * own page's hero, with its total in large digits and the number of transactions at the end.
 */
export function OccasionListHero({
  label,
  title,
  type,
  date,
  icon: iconName,
  totalMinor,
  count,
  countLabel,
  onPress,
}: OccasionListHeroProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const text = useHeroText();
  const { t, i18n } = useTranslation('occasions');
  const { width } = useWindowDimensions();
  const [size, setSize] = useState({ width, height: 180 });
  const amount = formatAmount(totalMinor, i18n.language === 'en' ? 'en' : 'ar');
  const none = t('history.empty.title');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        label,
        title,
        type,
        date,
        ...(count > 0
          ? [`${t('details.totalLabel')} ${amount} ${t('common:currency.EGP')}`, countLabel]
          : [none]),
      ]
        .filter(Boolean)
        .join(', ')}
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize({ width: w, height: h });
      }}
      style={({ pressed }) => [
        styles.shell,
        {
          boxShadow: isDark
            ? '0 8px 20px rgba(0, 0, 0, 0.35)'
            : '0 8px 20px rgba(15, 23, 42, 0.08)',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View
        style={[
          styles.card,
          // Under the gradient, for the moment before it is drawn.
          { backgroundColor: isDark ? '#121A24' : colors.heroEnd },
          isDark && styles.cardDark,
        ]}
      >
        <HeroBackground width={size.width} height={size.height} />
        <View style={styles.top}>
          <View style={styles.identity}>
            <Text style={[styles.small, { color: text.muted }]}>{label}</Text>
            <Text style={[styles.title, { color: text.strong }]} numberOfLines={2}>
              {title}
            </Text>
            <OccasionCaption type={type} date={date} color={text.muted} />
          </View>
          <Icon name={iconName} size={icon.size} color={text.strong} />
        </View>
        {count > 0 ? (
          <View style={styles.bottom}>
            <Text
              style={[styles.amount, { color: text.strong }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.5}
            >
              {amount}
            </Text>
            <Text style={[styles.small, { color: text.muted }]}>{countLabel}</Text>
          </View>
        ) : (
          <Text style={[styles.small, styles.none, { color: text.muted }]}>{none}</Text>
        )}
      </View>
    </Pressable>
  );
}

/** The card on top before its occasion is read: the same background, bones for the rest. */
export function OccasionListHeroSkeleton() {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { width } = useWindowDimensions();
  const [size, setSize] = useState({ width, height: 180 });
  return (
    <View
      testID="occasion-hero-skeleton"
      onLayout={(e) => {
        const { width: w, height: h } = e.nativeEvent.layout;
        setSize({ width: w, height: h });
      }}
      style={[
        styles.card,
        { backgroundColor: isDark ? '#121A24' : colors.heroEnd },
        isDark && styles.cardDark,
      ]}
    >
      <HeroBackground width={size.width} height={size.height} />
      <View style={styles.top}>
        <View style={styles.identity}>
          <Bone width={76} height={10} line={18} />
          <Bone width={132} height={18} line={28} />
          <Bone width={104} height={10} line={18} />
        </View>
        <Bone width={icon.size} height={icon.size} radius={radius.DEFAULT} />
      </View>
      <View style={styles.bottom}>
        <Bone width={136} height={32} line={40} radius={radius.md} />
        <Bone width={66} height={10} />
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shell: {
    borderRadius: radius.lg,
  },
  card: {
    borderRadius: radius.lg,
    padding: spacing.space5,
    overflow: 'hidden',
  },
  cardDark: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space3,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  small: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.amountMedium.fontSize,
    fontWeight: '700',
    lineHeight: 28,
  },
  // The count drops under a total that needs the whole line.
  bottom: {
    marginTop: spacing.space4,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.space3,
  },
  none: {
    marginTop: spacing.space4,
  },
  amount: {
    maxWidth: '100%',
    fontFamily: t.fontFamily,
    ...t.typography.amountLarge,
    fontVariant: ['tabular-nums'],
  },
}));
