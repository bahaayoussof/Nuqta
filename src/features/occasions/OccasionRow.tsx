import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View, type ViewInstance } from 'react-native';

import { Badge } from '@/components/Badge';
import { Icon, type IconName } from '@/components/Icon';
import { createStyles, icon, radius, spacing, useColors } from '@/theme/tokens';

/**
 * Canonical OccasionRow (DESIGN.md §16 OccasionRow, research R7, Stitch `occasions_list`): type
 * icon well, title over the `type • date` caption, and the linked-transaction count badge above a
 * direction-aware chevron. One pressable row inside a grouped surface; the parent draws dividers.
 */
export interface OccasionRowProps {
  title: string;
  caption: string;
  countLabel: string;
  icon: IconName;
  onPress: () => void;
  /** Coach-mark target: the count badge. */
  countRef?: Ref<ViewInstance>;
}

export function OccasionRow({
  title,
  caption,
  countLabel,
  icon: iconName,
  onPress,
  countRef,
}: OccasionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, caption, countLabel].filter(Boolean).join(', ')}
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
          <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
            {caption}
          </Text>
        </View>
      </View>
      <View style={styles.end}>
        <View ref={countRef} collapsable={false}>
          <Badge label={countLabel} tone="info" />
        </View>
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
  end: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    flexShrink: 0,
  },
}));
