import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { icon, spacing, typography, useColors } from './tokens';

/**
 * Shared AppHeader primitive (DESIGN.md §18). Consistent title alignment, back/close action,
 * safe-area handling, correct RTL behavior. Used by non-root sub-screens (e.g. Account/Profile,
 * DESIGN.md §36) that need back navigation — not shown on Welcome/Sign In/Sign Up/Forgot/Reset
 * per DESIGN.md §37–41.
 */
export interface AppHeaderProps {
  title: string;
  onBack?: () => void;
  onClose?: () => void;
  backAccessibilityLabel?: string;
  closeAccessibilityLabel?: string;
}

export function AppHeader({
  title,
  onBack,
  onClose,
  backAccessibilityLabel,
  closeAccessibilityLabel,
}: AppHeaderProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();

  // Chevrons are directional and must mirror with the app language's direction (not the
  // device's); X (close) is non-directional and must not.
  const BackIcon = i18n.dir() === 'rtl' ? ChevronRight : ChevronLeft;

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <View style={styles.action}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel={backAccessibilityLabel}
              hitSlop={spacing.space3}
            >
              <BackIcon size={icon.size} strokeWidth={icon.strokeWidth} color={colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        <Text
          style={[styles.title, { color: colors.textPrimary }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {title}
        </Text>

        <View style={styles.action}>
          {onClose ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              hitSlop={spacing.space3}
            >
              <X size={icon.size} strokeWidth={icon.strokeWidth} color={colors.textPrimary} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: spacing.space4,
  },
  action: {
    width: icon.size,
    alignItems: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    lineHeight: typography.headline.lineHeight,
  },
});

export default AppHeader;
