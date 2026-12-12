import { useTranslation } from 'react-i18next';
import { Modal, Text, View } from 'react-native';

import { Button } from './Button';
import { createStyles, elevation, radius, spacing, useColors, useElevationScheme } from './tokens';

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
  /** Omitted → information dialog with the cancel (close) action only (004 sync notices). */
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm?: () => void;
  /** Default destructive; `primary` for a non-destructive next step (004 "Sign in"). */
  confirmVariant?: 'destructive-outline' | 'primary';
  confirmLoading?: boolean;
  /** Localized failure shown above the actions; the dialog stays open (e.g. a failed delete). */
  errorText?: string | null;
  /** Stacked above cancel/confirm, for more than two choices (004 sign-out, D2). */
  extraActions?: {
    label: string;
    onPress: () => void;
    variant?: 'primary' | 'secondary' | 'destructive-outline';
    loading?: boolean;
    /** Short context under the button, so the label itself can stay short (one line). */
    hint?: string;
  }[];
}

export function Dialog({
  visible,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  confirmVariant = 'destructive-outline',
  confirmLoading = false,
  errorText,
  extraActions,
}: DialogProps) {
  const styles = useStyles();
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
          {extraActions?.map((action) => (
            <View key={action.label} style={styles.actionGroup}>
              <Button
                label={action.label}
                variant={action.variant ?? 'secondary'}
                onPress={action.onPress}
                loading={action.loading}
              />
              {action.hint ? (
                <Text style={[styles.hint, { color: colors.textSecondary }]}>{action.hint}</Text>
              ) : null}
            </View>
          ))}
          <View style={styles.actions}>
            <View style={styles.actionSlot}>
              <Button label={cancelLabel} variant="neutral" onPress={onCancel} />
            </View>
            {confirmLabel ? (
              <View style={styles.actionSlot}>
                <Button
                  label={confirmLabel}
                  variant={confirmVariant}
                  onPress={onConfirm}
                  loading={confirmLoading}
                />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = createStyles((t) => ({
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    fontWeight: t.typography.headline.fontWeight,
    lineHeight: t.typography.headline.lineHeight,
  },
  description: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  // Cancel on the left, the action on the right, in Arabic and English alike (owner, 2026-12-12):
  // the row ignores the layout direction so RTL does not swap them.
  actions: {
    direction: 'ltr',
    flexDirection: 'row',
    gap: spacing.space3,
    marginTop: spacing.space3,
  },
  actionSlot: {
    flex: 1,
  },
  actionGroup: {
    gap: spacing.space1,
  },
  hint: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));

export default Dialog;
