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
  icon: LucideIcon;
  /** `attention` only: icon in `warning`. */
  warning?: boolean;
  onPress?: () => void;
}

export function SyncStatusBar({ text, icon: Icon, warning = false, onPress }: SyncStatusBarProps) {
  const colors = useColors();
  const { i18n } = useTranslation();
  const Chevron = i18n.dir() === 'rtl' ? ChevronLeft : ChevronRight;

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={text}
      accessibilityLiveRegion="polite"
      style={({ pressed }) => [
        styles.bar,
        { backgroundColor: pressed ? colors.background : colors.surfaceSubtle },
      ]}
    >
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
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
    minHeight: 44,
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
});

export default SyncStatusBar;
