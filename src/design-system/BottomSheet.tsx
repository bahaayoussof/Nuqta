import { X, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { appLanguage } from '@/i18n';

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
      {/* 005 D5: a Modal window is not resized for the keyboard on Android, so a focused search
          field hid the picker results under it — lift the sheet above the keyboard. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.root, { direction: i18n.dir() }]}
      >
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
          {/* 005 D5: a 430-person picker grew past the screen and pushed the header (close,
              search) off it — the sheet is capped and its content scrolls under the header. */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    gap: spacing.space5,
    paddingTop: spacing.space3,
    paddingHorizontal: spacing.space5,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  body: {
    flexShrink: 1,
  },
  // Same spacing between the caller's children as the sheet had before the scroll wrapper.
  bodyContent: {
    gap: spacing.space5,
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
    fontWeight: appLanguage === 'ar' ? typography.headline.fontWeight : typography.title.fontWeight,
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
