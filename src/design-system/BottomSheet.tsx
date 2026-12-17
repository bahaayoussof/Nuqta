import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppScrollView } from './AppScrollView';
import { Icon, type IconName } from './Icon';

import {
  createStyles,
  elevation,
  icon,
  radius,
  SheetScope,
  spacing,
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
  subtitle?: string;
  icon?: IconName;
  closeAccessibilityLabel: string;
  onClose: () => void;
  children: ReactNode;
  /**
   * The sheet takes its full 90% height and the content its own scrolling (a virtualized list;
   * inside the default scroll view it would render every row).
   */
  fill?: boolean;
}

export function BottomSheet({
  visible,
  title,
  subtitle,
  icon: iconName,
  closeAccessibilityLabel,
  onClose,
  children,
  fill = false,
}: BottomSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = elevation.sheet[useElevationScheme()];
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
            fill && styles.fill,
            {
              backgroundColor: colors.sheetSurface,
              ...shadow,
            },
          ]}
        >
          <View
            style={[styles.handle, { backgroundColor: colors.sheetHandle }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <View style={styles.header}>
            <View style={styles.titleRow}>
              {iconName ? (
                <Icon
                  name={iconName}
                  size={icon.size - spacing.space1}
                  color={colors.textPrimary}
                />
              ) : null}
              <View style={styles.titleStack}>
                <Text
                  accessibilityRole="header"
                  style={[styles.title, { color: colors.textPrimary }]}
                >
                  {title}
                </Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              </View>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={closeAccessibilityLabel}
              hitSlop={spacing.space2}
              style={[styles.close, { backgroundColor: colors.sheetCard }]}
            >
              <Icon name="close" size={icon.size - spacing.space2} color={colors.textSecondary} />
            </Pressable>
          </View>
          {/* 005 D5: a 430-person picker grew past the screen and pushed the header (close,
              search) off it — the sheet is capped and its content scrolls under the header. */}
          {fill ? (
            <View style={[styles.fillBody, { paddingBottom: insets.bottom }]}>
              <SheetScope.Provider value>{children}</SheetScope.Provider>
            </View>
          ) : (
            <AppScrollView
              style={styles.body}
              contentContainerStyle={[
                styles.bodyContent,
                { paddingBottom: insets.bottom + spacing.space6 },
              ]}
              keyboardShouldPersistTaps="handled"
            >
              <SheetScope.Provider value>{children}</SheetScope.Provider>
            </AppScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = createStyles((t) => ({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    gap: spacing.space5,
    paddingTop: spacing.space3,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  body: {
    flexShrink: 1,
  },
  fill: {
    height: '90%',
  },
  fillBody: {
    flex: 1,
  },
  // The side and bottom padding is inside the scroll view, which would otherwise clip the shadow
  // of a card in it.
  bodyContent: {
    paddingHorizontal: spacing.space5,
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
    paddingHorizontal: spacing.space5,
  },
  titleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  titleStack: {
    flexShrink: 1,
    alignItems: 'flex-start',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    lineHeight: t.typography.headline.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
  subtitle: {
    fontFamily: t.fontFamily,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#8B98AC',
  },
  close: {
    width: icon.size + spacing.space2,
    height: icon.size + spacing.space2,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
