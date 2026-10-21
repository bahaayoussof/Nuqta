import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import {
  elevation,
  fontFamily,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared Dialog primitive (DESIGN.md §23). Known use: destructive confirmation (e.g. account
 * deletion, US7). Cancel + destructive-confirm actions; the destructive action uses the shared
 * `Button` destructive-outline style, per DESIGN.md.
 */
export interface DialogProps {
  visible: boolean;
  title: string;
  description?: string;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
  /** Localized failure shown above the actions; the dialog stays open (e.g. a failed delete). */
  errorText?: string | null;
}

export function Dialog({
  visible,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  confirmLoading = false,
  errorText,
}: DialogProps) {
  const colors = useColors();
  const shadow = elevation.elevation2[useElevationScheme()];
  const { i18n } = useTranslation();

  // A Modal is its own native root, so it does not inherit the app's layout direction.
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay, direction: i18n.dir() }]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surfaceElevated,
              shadowColor: shadow.shadowColor,
              shadowOffset: shadow.shadowOffset,
              shadowOpacity: shadow.shadowOpacity,
              shadowRadius: shadow.shadowRadius,
              elevation: shadow.elevation,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          {description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]}>{description}</Text>
          ) : null}
          {errorText ? (
            <Text accessibilityRole="alert" style={[styles.description, { color: colors.error }]}>
              {errorText}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <View style={styles.actionSlot}>
              <Button label={cancelLabel} variant="neutral" onPress={onCancel} />
            </View>
            <View style={styles.actionSlot}>
              <Button
                label={confirmLabel}
                variant="destructive-outline"
                onPress={onConfirm}
                loading={confirmLoading}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.space6,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: radius.lg,
    padding: spacing.space6,
    gap: spacing.space3,
  },
  title: {
    fontFamily,
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    lineHeight: typography.headline.lineHeight,
  },
  description: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.space3,
    marginTop: spacing.space3,
  },
  actionSlot: {
    flex: 1,
  },
});

export default Dialog;
