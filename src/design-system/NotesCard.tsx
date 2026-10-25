import { NotebookText } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { FormGroup } from './FormGroup';
import { fontFamily, icon, spacing, typography, useColors } from './tokens';

/**
 * Shared notes card (DESIGN.md §28, Stitch `person_details_canonical`): one surface with a muted
 * `NotebookText` icon + header title, and the notes text below (line breaks kept). Used on Person
 * Details and Occasion Details; extracted from Person Details (B2 = A) with identical rendering.
 */
export function NotesCard({ title, text }: { title: string; text: string }) {
  const colors = useColors();
  return (
    <FormGroup>
      <View style={styles.notes}>
        <View style={styles.titleRow}>
          <NotebookText
            size={icon.size - spacing.space2}
            strokeWidth={icon.strokeWidth}
            color={colors.textMuted}
          />
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {title}
          </Text>
        </View>
        <Text style={[styles.text, { color: colors.textSecondary }]}>{text}</Text>
      </View>
    </FormGroup>
  );
}

const styles = StyleSheet.create({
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
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  text: {
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
});

export default NotesCard;
