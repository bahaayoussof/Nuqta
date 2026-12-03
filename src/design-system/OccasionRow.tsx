import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { SyncState } from '@/services/local/accountStore';

import { Badge, SyncStateBadge } from './Badge';
import { fontFamily, icon, radius, spacing, typography, useColors } from './tokens';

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
  icon: LucideIcon;
  syncState?: SyncState;
  onPress: () => void;
}

export function OccasionRow({
  title,
  caption,
  countLabel,
  icon: Icon,
  syncState,
  onPress,
}: OccasionRowProps) {
  const colors = useColors();
  const { t, i18n } = useTranslation();
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight;
  const marker = syncState && syncState !== 'synced' ? t(`sync:marker.${syncState}`) : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, caption, countLabel, marker].filter(Boolean).join(', ')}
      // Pressed tint = canvas (export `slate-50`), as PersonRow.
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}
    >
      <View style={[styles.well, { backgroundColor: colors.surfaceSubtle }]}>
        <Icon
          size={icon.size - spacing.space1}
          strokeWidth={icon.strokeWidth}
          color={colors.textSecondary}
        />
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
      <View style={styles.end}>
        <Badge label={countLabel} tone="info" />
        <Chevron
          size={icon.size - spacing.space2}
          strokeWidth={icon.strokeWidth}
          color={colors.textMuted}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    padding: spacing.space4,
  },
  well: {
    width: spacing.space10,
    height: spacing.space10,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // `flex-start`, not stretch: a stretched Text aligns by its first strong character, so a Latin
  // title would jump to the far edge in RTL.
  identity: {
    flex: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily,
    fontSize: typography.bodyStrong.fontSize,
    fontWeight: typography.bodyStrong.fontWeight,
    lineHeight: typography.bodyStrong.lineHeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  end: {
    alignItems: 'flex-end',
    gap: spacing.space1,
  },
});

export default OccasionRow;
