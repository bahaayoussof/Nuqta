import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { fontFamily, icon, spacing, typography, useColors } from './tokens';

/**
 * App-wide sync strip (DESIGN.md §43 Sync state, contracts/ui-states.md): full width between the
 * header and the content, `surfaceSubtle`, icon + caption at the start, chevron only when there
 * is an action. Hidden states are the caller's choice (render nothing). Polite live region, label
 * = the visible text.
 */
export interface SyncStatusBarProps {
  text: string;
  /** Static screen-reader label when `text` contains live-updating values (e.g. sync %). */
  accessibilityLabel?: string;
  icon: LucideIcon;
  /** `attention` only: icon in `warning`. */
  warning?: boolean;
  /** Syncing progress (0–100): renders a thin progress bar along the bottom edge. */
  progress?: number;
  onPress?: () => void;
}

export function SyncStatusBar({
  text,
  accessibilityLabel,
  icon: Icon,
  warning = false,
  progress,
  onPress,
}: SyncStatusBarProps) {
  const colors = useColors();
  const { i18n } = useTranslation();
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight;
  const clampedProgress =
    progress !== undefined ? Math.min(100, Math.max(0, progress)) : undefined;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={accessibilityLabel ?? text}
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: pressed ? colors.background : colors.surfaceSubtle },
      ]}
    >
      <View style={styles.row}>
        <Icon
          size={icon.size - spacing.space2}
          strokeWidth={icon.strokeWidth}
          color={warning ? colors.warning : colors.textSecondary}
        />
        <View style={styles.textSlot}>
          <Text style={[styles.text, { color: colors.textSecondary }]} numberOfLines={2}>
            {text}
          </Text>
        </View>
        {onPress ? (
          <Chevron
            size={icon.size - spacing.space2}
            strokeWidth={icon.strokeWidth}
            color={colors.textMuted}
          />
        ) : null}
      </View>
      {clampedProgress !== undefined ? (
        <View
          testID="sync-progress-bar"
          importantForAccessibility="no"
          style={[styles.progressTrack, { backgroundColor: colors.borderStrong }]}
        >
          <View
            style={[
              styles.progressFill,
              { width: `${clampedProgress}%`, backgroundColor: colors.focus },
            ]}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 44,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    paddingVertical: spacing.space2,
    paddingHorizontal: spacing.space4,
  },
  // `flex-start`, not stretch: RTL start alignment follows the app language (cerebrum bug-035).
  textSlot: {
    flex: 1,
    alignItems: 'flex-start',
  },
  text: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
});

export default SyncStatusBar;
