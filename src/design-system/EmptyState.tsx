import { Text, View } from 'react-native';

import { Button } from './Button';
import { createStyles, spacing, useColors } from './tokens';

/**
 * Shared EmptyState (DESIGN.md §21): one structure, only the content changes (no persons, no
 * search results, no transactions). No illustration.
 */
export interface EmptyStateProps {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Stretch to fill remaining vertical space (e.g. `FlatList` `ListEmptyComponent`) and center. */
  centered?: boolean;
}

export function EmptyState({ title, body, actionLabel, onAction, centered }: EmptyStateProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <View style={[styles.container, centered && styles.centered]}>
      <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: colors.textSecondary }]}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" fullWidth={false} onPress={onAction} />
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  container: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space8,
    paddingHorizontal: spacing.space4,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.headline.fontSize,
    fontWeight: t.typography.headline.fontWeight,
    lineHeight: t.typography.headline.lineHeight,
    textAlign: 'center',
  },
  body: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));

export default EmptyState;
