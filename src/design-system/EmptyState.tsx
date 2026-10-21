import { StyleSheet, Text, View } from 'react-native';

import { Button } from './Button';
import { fontFamily, spacing, typography, useColors } from './tokens';

/**
 * Shared EmptyState (DESIGN.md §21): one structure, only the content changes (no persons, no
 * search results, no transactions). No illustration.
 */
export interface EmptyStateProps {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ title, body, actionLabel, onAction }: EmptyStateProps) {
  const colors = useColors();
  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" fullWidth={false} onPress={onAction} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space4,
  },
  title: {
    fontFamily,
    fontSize: typography.headline.fontSize,
    fontWeight: typography.headline.fontWeight,
    lineHeight: typography.headline.lineHeight,
    textAlign: 'center',
  },
  body: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
    textAlign: 'center',
  },
});

export default EmptyState;
