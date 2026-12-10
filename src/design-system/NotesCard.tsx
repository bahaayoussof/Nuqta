import { Text, View } from 'react-native';

import { FormGroup } from './FormGroup';
import { Icon } from './Icon';
import { createStyles, icon, spacing, useColors } from './tokens';

/**
 * Shared notes card (DESIGN.md §28, Stitch `person_details_canonical`): one surface with a muted
 * `notebook` icon + header title, and the notes text below (line breaks kept). Used on Person
 * Details and Occasion Details; extracted from Person Details (B2 = A) with identical rendering.
 */
export function NotesCard({ title, text }: { title: string; text: string }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <FormGroup>
      <View style={styles.notes}>
        <View style={styles.titleRow}>
          <Icon name="notebook" size={icon.size - spacing.space2} color={colors.textMuted} />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
        </View>
        <Text style={[styles.text, { color: colors.textSecondary }]}>{text}</Text>
      </View>
    </FormGroup>
  );
}

const useStyles = createStyles((t) => ({
  // `flex-start`: a stretched Text aligns by its first strong character (Latin notes in RTL).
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
  text: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default NotesCard;
