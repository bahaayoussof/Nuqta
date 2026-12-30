import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View, useWindowDimensions } from 'react-native';

import { occasionTypeIcon } from '@/features/occasions/occasionTypes';
import { formatAmount } from '@/lib/money';
import type { OccasionType } from '@/types/occasions';

import { HeroBackground, useHeroText } from '@/components/HeroBackground';
import { HeroNote } from '@/components/HeroNote';
import { Icon } from '@/components/Icon';
import { Bone } from '@/components/Skeleton';
import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';

export interface OccasionHeroCardProps {
  title: string;
  subtitle?: string;
  type: OccasionType;
  notes?: string | null;
  /** null when the transactions could not be read: the card then shows no total. */
  totalMinor: bigint | null;
  currencyLabel: string;
}

const PADDING = { x: 22, y: 20 } as const;

/**
 * Full-width occasion detail hero card: title, type and date with the occasion type badge, then the
 * total alone at the start side (Zaki, Dec 24: no received / paid, no boxes), and the note last, as
 * on a person's card.
 */
export function OccasionHeroCard({
  title,
  subtitle,
  type,
  notes,
  totalMinor,
  currencyLabel,
}: OccasionHeroCardProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const { t, i18n } = useTranslation('occasions');
  const { width } = useWindowDimensions();
  const language = i18n.language === 'en' ? 'en' : 'ar';

  const amount = totalMinor === null ? null : formatAmount(totalMinor, language);
  const { strong: nameColor, muted: mutedColor } = useHeroText();
  // The card without its note: the gradient spans that part and its last colour goes on below it,
  // so opening the note changes nothing above.
  const [main, setMain] = useState({ width, height: 240 });

  return (
    <View
      style={[
        styles.shadowShell,
        {
          boxShadow: isDark
            ? '0 22px 44px rgba(0, 0, 0, 0.5)'
            : '0 12px 28px rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      <View
        style={[
          styles.card,
          {
            // Under the gradient, for the moment before it is drawn at a new size.
            backgroundColor: isDark ? '#121A24' : colors.heroEnd,
            borderTopWidth: isDark ? 1 : 0,
            borderTopColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
          },
        ]}
      >
        <HeroBackground width={main.width} height={main.height} />

        <View
          onLayout={(e) => {
            const { width: w, height: h } = e.nativeEvent.layout;
            setMain({ width: w + 2 * PADDING.x, height: h + 2 * PADDING.y });
          }}
        >
          <View style={styles.topRow}>
            <View style={styles.identity}>
              <Text style={[styles.name, { color: nameColor }]} numberOfLines={2}>
                {title}
              </Text>
              {subtitle ? (
                <Text style={[styles.subtitle, { color: mutedColor }]} numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <View
              style={[
                styles.typeBadge,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.07)' : colors.surfaceSubtle,
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.10)' : colors.borderDefault,
                },
              ]}
            >
              <Icon name={occasionTypeIcon[type]} size={22} color={nameColor} />
            </View>
          </View>

          {amount === null ? null : (
            <>
              <Text style={[styles.totalLabel, { color: mutedColor }]}>
                {t('details.totalLabel')}
              </Text>

              <View
                accessible
                accessibilityLabel={`${t('details.totalLabel')}, ${amount} ${currencyLabel}`}
                style={styles.amountRow}
              >
                <View style={styles.amountGroup}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                    style={[
                      styles.amount,
                      { color: nameColor },
                      isDark
                        ? {
                            textShadowColor: 'rgba(244, 247, 251, 0.18)',
                            textShadowOffset: { width: 0, height: 0 },
                            textShadowRadius: 18,
                          }
                        : undefined,
                    ]}
                  >
                    {amount}
                  </Text>
                  <Text style={[styles.currency, { color: nameColor }]}>{currencyLabel}</Text>
                </View>
              </View>
            </>
          )}
        </View>

        <HeroNote text={notes} style={styles.note} />
      </View>
    </View>
  );
}

/**
 * The page's card before its occasion is read (Zaki's drawing, Dec 29): the same background, the
 * fixed label over the total, bones for the rest.
 */
export function OccasionHeroCardSkeleton() {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { t } = useTranslation('occasions');
  const { muted: mutedColor } = useHeroText();
  const { width } = useWindowDimensions();
  const [main, setMain] = useState({ width, height: 200 });
  return (
    <View
      testID="occasion-hero-skeleton"
      style={[
        styles.card,
        {
          backgroundColor: isDark ? '#121A24' : colors.heroEnd,
          borderTopWidth: isDark ? 1 : 0,
          borderTopColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
        },
      ]}
    >
      <HeroBackground width={main.width} height={main.height} />
      <View
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setMain({ width: w + 2 * PADDING.x, height: h + 2 * PADDING.y });
        }}
      >
        <View style={styles.topRow}>
          <View style={styles.identity}>
            <Bone width={148} height={20} line={28} radius={10} />
            <Bone width={103} height={10} line={17} style={styles.subtitleBone} />
          </View>
          <Bone width={46} height={46} radius={16} />
        </View>
        <Text style={[styles.totalLabel, { color: mutedColor }]}>{t('details.totalLabel')}</Text>
        <View style={styles.amountRow}>
          <View style={styles.amountBones}>
            <Bone width={158} height={36} line={44} radius={12} />
            <Bone width={34} height={12} />
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  shadowShell: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderTopWidth: 1,
    paddingHorizontal: PADDING.x,
    paddingVertical: PADDING.y,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  name: {
    fontFamily: t.fontFamily,
    fontSize: 22,
    fontWeight: '500',
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 5,
  },
  subtitleBone: {
    marginTop: 5,
  },
  typeBadge: {
    width: 46,
    height: 46,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  totalLabel: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 24,
  },
  amountRow: {
    marginTop: 7,
    flexDirection: 'row',
    alignItems: 'center',
  },
  amountBones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  amountGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexShrink: 1,
  },
  amount: {
    fontFamily: t.fontFamily,
    // The size of a person's amounts.
    fontSize: 38,
    fontWeight: '700',
    lineHeight: 44,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  currency: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.secondary.lineHeight,
    flexShrink: 0,
  },
  note: {
    marginTop: spacing.space4,
  },
}));
