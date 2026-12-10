import { Text, View } from 'react-native';

import { createStyles, elevation, radius, spacing, useColors, useElevationScheme } from './tokens';

/**
 * Shared Toast / feedback primitive (DESIGN.md §24/§43). Short, localized, non-blocking
 * success/error feedback — one visual structure reused everywhere (account-deletion outcome,
 * confirmation/reset-email "sent"/"resent" feedback, etc.).
 *
 * Purely presentational and controlled by the caller via `visible` — no internal auto-dismiss
 * timer is built in, since no duration value is defined in DESIGN.md or the Component Showcase
 * and one is not invented here. Callers own show/hide timing.
 */
export type ToastVariant = 'success' | 'error';

export interface ToastProps {
  visible: boolean;
  message: string;
  variant?: ToastVariant;
}

export function Toast({ visible, message, variant = 'success' }: ToastProps) {
  const styles = useStyles();
  const colors = useColors();
  const elevationScheme = useElevationScheme();
  if (!visible) return null;

  const accentColor = variant === 'success' ? colors.success : colors.error;
  const shadow = elevation.elevation1[elevationScheme];

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surfaceElevated,
          borderStartColor: accentColor,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
        },
      ]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Text style={[styles.message, { color: colors.textPrimary }]}>{message}</Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    borderRadius: radius.md,
    // space1 (4px), not an invented width — the token scale has no dedicated "accent bar"
    // value, so this reuses the smallest defined spacing token rather than a bespoke number.
    borderStartWidth: spacing.space1,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  message: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));

export default Toast;
