import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import type { SyncState } from '@/services/local/accountStore';

import { Badge, SyncStateBadge } from './Badge';
import { Icon, type IconName } from './Icon';
import { createStyles, icon, radius, spacing, useColors } from './tokens';

/**
 * Canonical OccasionRow (DESIGN.md §16 OccasionRow, research R7, Stitch `occasions_list`): type
 * icon well, title over the `type • date` caption, and the linked-transaction count badge above a
 * direction-aware chevron. One pressable row inside a grouped surface; the parent draws dividers.
 * 004: optional sync marker under the caption (§43 Sync state).
 */
export interface OccasionRowProps {
  title: string;
  caption: string;
  countLabel: string;
  icon: IconName;
  syncState?: SyncState;
  onPress: () => void;
}

export function OccasionRow({
  title,
  caption,
  countLabel,
  icon: iconName,
  syncState,
  onPress,
}: OccasionRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const chevron = i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight';
  const marker = syncState && syncState !== 'synced' ? t(`sync:marker.${syncState}`) : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, caption, countLabel, marker].filter(Boolean).join(', ')}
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
          <SyncStateBadge state={syncState} />
        </View>
      </View>
      <View style={styles.end}>
        <Badge label={countLabel} tone="info" />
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

export default OccasionRow;
