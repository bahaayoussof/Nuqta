import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { formatCalendarDate } from '@/lib/dates';
import { createStyles, spacing, useColors, useElevationScheme } from '@/theme/tokens';
import type { OccasionType } from '@/types/occasions';

import { OccasionCaption } from './OccasionCaption';
import { OccasionHeroBackground, useOccasionHeroText } from './OccasionHeroBackground';
import { occasionTypeIcon } from './occasionTypes';

const TITLE_LINE = 32;
const CAPTION_LINE = 16;
const PADDING = 24;
/** What is not filled in yet. */
const FADED = 0.35;

export interface OccasionFormHeroProps {
  title: string;
  /** Empty until one is chosen. */
  type: string;
  date: string;
}

/**
 * The occasion as it is being written, at the top of its form (Zaki, Dec 25): the name, type and
 * date take the place of their faded stand-ins the moment they are typed or chosen. Only a picture
 * of the fields below it, so a screen reader passes over it. It is as tall as a name of two lines
 * from the start, so the fields never move while the name is typed.
 */
export function OccasionFormHero({ title, type, date }: OccasionFormHeroProps) {
  const styles = useStyles();
  const colors = useColors();
  const isDark = useElevationScheme() === 'dark';
  const { t, i18n } = useTranslation('occasions');
  const { strong } = useOccasionHeroText();
  // As at the top of the list: the small words sit on the glow.
  const muted = colors.textSecondary;
  const { width, fontScale } = useWindowDimensions();
  const minHeight =
    2 * PADDING + (2 * TITLE_LINE + CAPTION_LINE) * Math.max(1, fontScale) + spacing.space1;
  const [size, setSize] = useState({ width, height: minHeight });
  const name = title.trim();
  const caption = type || date;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.shell,
        {
          boxShadow: isDark
            ? '0 8px 20px rgba(0, 0, 0, 0.35)'
            : '0 8px 20px rgba(15, 23, 42, 0.08)',
        },
      ]}
    >
      <View
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          setSize({ width: w, height: h });
        }}
        style={[
          styles.card,
          // Under the gradient, for the moment before it is drawn.
          { minHeight, backgroundColor: isDark ? '#121A24' : colors.heroEnd },
          isDark && styles.cardDark,
        ]}
      >
        <OccasionHeroBackground width={size.width} height={size.height} />
        <View style={styles.row}>
          <View style={styles.identity}>
            <Text
              style={[styles.title, { color: strong }, !name && styles.faded]}
              numberOfLines={2}
            >
              {name || t('form.heroTitle')}
            </Text>
            {caption ? (
              <OccasionCaption
                type={type && t(`types.${type}`)}
                date={date ? formatCalendarDate(date, i18n.language) : null}
                color={muted}
              />
            ) : (
              <Text style={[styles.caption, styles.faded, { color: strong }]}>
                {t('form.heroCaption')}
              </Text>
            )}
          </View>
          <View style={[styles.icon, !type && styles.faded]}>
            <Icon
              name={type ? occasionTypeIcon[type as OccasionType] : 'calendarMark'}
              size={TITLE_LINE}
              color={strong}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  // Above the fields it is fixed over, so its shadow falls on them.
  shell: {
    zIndex: 1,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  card: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    paddingHorizontal: PADDING,
    paddingVertical: PADDING,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardDark: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space4,
  },
  // `flex-start`: RTL start alignment follows the app language, not the text's first letter.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: 24,
    fontWeight: '700',
    lineHeight: TITLE_LINE,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  faded: {
    opacity: FADED,
  },
  icon: {
    flexShrink: 0,
  },
}));
