import { Text, View } from 'react-native';

import { useCentredLabel } from './opticalCentring';
import {
  type ColorRole,
  createStyles,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared Badge (DESIGN.md §12). Radius is locked at 4px — never a pill. The label always carries
 * the meaning, so status never depends on color alone. `summary` is the slightly larger badge of
 * the balance summary (§17).
 */
export type BadgeTone = 'received' | 'paid' | 'neutral' | 'info' | 'warning';

const toneRoles: Record<BadgeTone, { text: ColorRole; surface: ColorRole }> = {
  received: { text: 'received', surface: 'receivedSurface' },
  paid: { text: 'paid', surface: 'paidSurface' },
  neutral: { text: 'neutral', surface: 'neutralSurface' },
  info: { text: 'textSecondary', surface: 'surfaceSubtle' },
  warning: { text: 'warning', surface: 'warningSurface' },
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
  const styles = useStyles();
  const colors = useColors();
  const roles = toneRoles[tone];
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(
    (size === 'summary' ? typography.secondary : typography.caption).fontSize,
  );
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
          centred,
          { color: colors[roles.text] },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const useStyles = createStyles((t) => ({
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
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  summaryLabel: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
