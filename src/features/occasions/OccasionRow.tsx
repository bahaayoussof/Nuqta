import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, useWindowDimensions, View, type ViewInstance } from 'react-native';

import { Badge } from '@/components/Badge';
import { Icon, type IconName } from '@/components/Icon';
import { createStyles, icon, radius, spacing, useColors } from '@/theme/tokens';

/** The dot between type and date with its two spaces, at the caption's size. */
const SEPARATOR = 10;

/**
 * Canonical OccasionRow (DESIGN.md §16 OccasionRow, research R7, Stitch `occasions_list`): type
 * icon well, title over the `type • date` caption, and the linked-transaction count badge beside a
 * direction-aware chevron. One pressable row inside a grouped surface; the parent draws dividers.
 *
 * The badge is the number alone, and only when there are transactions: with the word the date was
 * cut short even at the normal text size (Zaki, Dec 25). A screen reader still hears it in words.
 */
export interface OccasionRowProps {
  title: string;
  type: string;
  /** Written out in full, never cut: it moves under the type when the line is too short. */
  date: string | null;
  count: number;
  /** The count in words, for a screen reader. */
  countLabel: string;
  icon: IconName;
  onPress: () => void;
  /** Coach-mark target: the count badge; nothing when the occasion has no transactions. */
  countRef?: Ref<ViewInstance>;
}

export function OccasionRow({
  title,
  type,
  date,
  count,
  countLabel,
  icon: iconName,
  onPress,
  countRef,
}: OccasionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const separator = SEPARATOR * useWindowDimensions().fontScale;
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, type, date, countLabel].filter(Boolean).join(', ')}
      // Pressed tint = canvas (export `slate-50`), as PersonRow.
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={styles.leading}>
        <View style={[styles.well, { backgroundColor: colors.surfaceSubtle }]}>
          <Icon name={iconName} size={icon.size - spacing.space1} color={colors.textSecondary} />
        </View>
        <View style={styles.identity}>
          <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
            {title}
          </Text>
          {/* Each part carries the dot before it, and the first of a line has its dot cut away. */}
          <View style={styles.captionClip}>
            <View style={[styles.captionParts, { marginStart: -separator }]}>
              {[type, date].filter(Boolean).map((part) => (
                <View key={part} style={styles.captionPart}>
                  <Text
                    style={[
                      styles.caption,
                      styles.dot,
                      { width: separator, color: colors.textMuted },
                    ]}
                  >
                    •
                  </Text>
                  <Text
                    style={[styles.caption, styles.captionText, { color: colors.textMuted }]}
                    numberOfLines={1}
                  >
                    {part}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>
      <View style={styles.end}>
        {count > 0 ? (
          <View ref={countRef} collapsable={false}>
            <Badge label={String(count)} tone="info" />
          </View>
        ) : null}
        <Icon name={chevron} size={icon.size - spacing.space2} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.space3,
    paddingVertical: spacing.space4,
    paddingHorizontal: spacing.space5,
  },
  leading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minWidth: 0,
  },
  well: {
    width: spacing.space10,
    height: spacing.space10,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // title would jump to the far edge in RTL.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.bodyStrong.fontSize,
    fontWeight: t.typography.bodyStrong.fontWeight,
    lineHeight: t.typography.bodyStrong.lineHeight,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  captionClip: {
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  captionParts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  captionPart: {
    flexDirection: 'row',
    maxWidth: '100%',
  },
  captionText: {
    flexShrink: 1,
  },
  dot: {
    textAlign: 'center',
  },
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    flexShrink: 0,
  },
}));
