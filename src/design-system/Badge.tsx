import { StyleSheet, Text, View } from 'react-native';

import { fontFamily, radius, spacing, typography, useColors, type ColorRole } from './tokens';

/**
 * Shared Badge (DESIGN.md §12). Radius is locked at 4px — never a pill. The label always carries
 * the meaning, so status never depends on color alone. `summary` is the slightly larger badge of
 * the balance summary (§17).
 */
export type BadgeTone = 'received' | 'paid' | 'neutral' | 'info';

const toneRoles: Record<BadgeTone, { text: ColorRole; surface: ColorRole }> = {
  received: { text: 'received', surface: 'receivedSurface' },
  paid: { text: 'paid', surface: 'paidSurface' },
  neutral: { text: 'neutral', surface: 'neutralSurface' },
  info: { text: 'textSecondary', surface: 'surfaceSubtle' },
};

export function Badge({
  label,
  tone,
  size = 'row',
}: {
  label: string;
  tone: BadgeTone;
  size?: 'row' | 'summary';
}) {
  const colors = useColors();
  const roles = toneRoles[tone];
  return (
    <View
      style={[
        styles.badge,
        size === 'summary' && styles.summary,
        { backgroundColor: colors[roles.surface] },
      ]}
    >
      <Text
        style={[
          size === 'summary' ? styles.summaryLabel : styles.label,
          { color: colors[roles.text] },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.badge,
    paddingHorizontal: spacing.space2,
    paddingVertical: spacing.space1 / 2,
  },
  summary: {
    alignSelf: 'center',
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space1,
  },
  label: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  summaryLabel: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
});

export default Badge;
