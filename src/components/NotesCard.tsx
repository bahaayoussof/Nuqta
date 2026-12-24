import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { FormGroup } from './FormGroup';
import { Icon } from './Icon';
import { textDirection } from '@/lib/bidi';
import { createStyles, icon, spacing, useColors } from '@/theme/tokens';

/**
 * Shared notes card (DESIGN.md §28, Stitch `person_details_canonical`): one surface with a muted
 * `notebook` icon + header title, and the notes text below (line breaks kept). Used on Person
 * Details and Occasion Details; extracted from Person Details (B2 = A) with identical rendering.
 */
export function NotesCard({ title, text }: { title: string; text: string }) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  return (
    <FormGroup>
      <View style={styles.notes}>
        <View style={styles.titleRow}>
          <Icon name="notebook" size={icon.size - spacing.space2} color={colors.textMuted} />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
        </View>
        <Text
          style={[
            styles.text,
            { color: colors.textSecondary, direction: textDirection(text, i18n.dir()) },
          ]}
        >
          {text}
        </Text>
      </View>
    </FormGroup>
  );
}

const useStyles = createStyles((t) => ({
  notes: {
    alignItems: 'flex-start',
    gap: spacing.space2,
    padding: spacing.space4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  // The full width, so a note in the other language reaches its own side.
  text: {
    alignSelf: 'stretch',
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
