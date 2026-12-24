import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { createStyles, useColors, useElevationScheme } from '@/theme/tokens';

const ACTION_COLORS = {
  light: { background: '#101827', text: '#FFFFFF' },
  dark: { background: '#F5F7FA', text: '#0B0F17' },
} as const;

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, body, actionLabel, onAction }: EmptyStateProps) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const isDark = scheme === 'dark';
  const actionPalette = ACTION_COLORS[scheme];

  return (
    <View style={styles.container}>
      {icon ? (
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: isDark ? 'rgba(255, 255, 255, 0.06)' : '#EDF1F6' },
          ]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Icon name={icon} size={26} color={colors.textSecondary} />
        </View>
      ) : null}
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: colors.textMuted }]}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: actionPalette.background },
            pressed && styles.actionPressed,
          ]}
        >
          <Text style={[styles.actionLabel, { color: actionPalette.text }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    alignItems: 'center',
    paddingTop: 44,
    paddingHorizontal: 32,
    paddingBottom: 40,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: 19,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 8,
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 250,
  },
  action: {
    marginTop: 24,
    borderRadius: 999,
    height: 48,
    minWidth: 170,
    paddingHorizontal: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPressed: {
    opacity: 0.85,
  },
  actionLabel: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    fontWeight: '500',
  },
}));
