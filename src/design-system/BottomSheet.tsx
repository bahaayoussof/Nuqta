import { X, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  elevation,
  fontFamily,
  icon,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared BottomSheet (DESIGN.md §22, Stitch `filter_bottom_sheet_canonical`): scrim, sheet at the
 * bottom with a decorative handle, header (icon + title, circular close) and the caller's
 * content. Close button, Android back and a scrim tap all call `onClose`.
 */
// ponytail: no drag-to-dismiss (would need a gesture library); the handle is decorative only.
export interface BottomSheetProps {
  visible: boolean;
  title: string;
  icon?: LucideIcon;
  closeAccessibilityLabel: string;
  onClose: () => void;
  children: ReactNode;
}

export function BottomSheet({
  visible,
  title,
  icon: Icon,
  closeAccessibilityLabel,
  onClose,
  children,
}: BottomSheetProps) {
  const colors = useColors();
  const shadow = elevation.elevation2[useElevationScheme()];
  const insets = useSafeAreaInsets();
  const { i18n } = useTranslation();

  // A Modal is its own native root, so it does not inherit the app's layout direction.
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.root, { direction: i18n.dir() }]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onClose}
          accessible={false}
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surfaceElevated,
              paddingBottom: insets.bottom + spacing.space6,
              ...shadow,
            },
          ]}
        >
          <View
            style={[styles.handle, { backgroundColor: colors.borderStrong }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              {Icon ? (
                <Icon
                  size={icon.size - spacing.space1}
                  strokeWidth={icon.strokeWidth}
                  color={colors.textPrimary}
                />
              ) : null}
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: colors.textPrimary }]}
              >
                {title}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              hitSlop={spacing.space2}
              style={[styles.close, { backgroundColor: colors.surfaceSubtle }]}
            >
              <X
                size={icon.size - spacing.space2}
                strokeWidth={icon.strokeWidth}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    gap: spacing.space5,
    paddingTop: spacing.space3,
    paddingHorizontal: spacing.space5,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  handle: {
    alignSelf: 'center',
    width: spacing.space10,
    height: spacing.space1 + 2,
    borderRadius: radius.full,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  title: {
    fontFamily,
    fontSize: typography.headline.fontSize,
    lineHeight: typography.headline.lineHeight,
    fontWeight: typography.title.fontWeight,
  },
  close: {
    width: icon.size + spacing.space2,
    height: icon.size + spacing.space2,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default BottomSheet;
