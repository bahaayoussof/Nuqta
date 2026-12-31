import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useInkCentred } from './opticalCentring';
import { createStyles, hairlineWidth, highlightRow, spacing, useColors } from '@/theme/tokens';

export interface HighlightRowProps {
  /** A highlight behind the row and bold words, in place of a tick. */
  selected: boolean;
  /** The card's first row has no divider above it. */
  first: boolean;
  onPress: () => void;
  /** What leads the row: a flag (with `includeFontPadding: false`), an icon. */
  leading?: ReactNode;
  label: string;
  /** Muted words at the row's end: a dial code, a count. */
  value?: string;
  accessibilityLabel: string;
}

/**
 * One choice in a sheet's card (Zaki, Dec 31). The highlight, what leads the row, the words and
 * the value all share one middle: each text is moved by the letters it draws, so no screen has to
 * tune it. Every row is moved the same way, so picking one shifts nothing. Render it inside the
 * sheet, so that it takes the sheet's colours.
 */
export function HighlightRow({
  selected,
  first,
  onPress,
  leading,
  label,
  value,
  accessibilityLabel,
}: HighlightRowProps) {
  const styles = useStyles();
  const colors = useColors();
  const centredLabel = useInkCentred(LABEL_SIZE);
  const centredValue = useInkCentred(VALUE_SIZE);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected, checked: selected }}
      style={({ pressed }) => [
        styles.row,
        !first && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
        pressed && { backgroundColor: colors.surfaceSubtle },
      ]}
    >
      {selected ? (
        <View style={[styles.highlight, { backgroundColor: colors.surfaceSubtle }]} />
      ) : null}
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <Text
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[
          styles.label,
          selected && styles.selectedText,
          centredLabel(label),
          { color: colors.textPrimary },
        ]}
      >
        {label}
      </Text>
      {value ? (
        <Text
          style={[
            styles.value,
            selected && styles.selectedText,
            centredValue(value),
            { color: colors.textSecondary },
          ]}
        >
          {value}
        </Text>
      ) : null}
    </Pressable>
  );
}

const LABEL_SIZE = 15;
const VALUE_SIZE = 13;

const useStyles = createStyles((t) => ({
  row: {
    height: highlightRow.height,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
  },
  // Behind the row's content, inside the card.
  highlight: {
    position: 'absolute',
    top: highlightRow.inset,
    bottom: highlightRow.inset,
    start: highlightRow.side,
    end: highlightRow.side,
    borderRadius: highlightRow.radius,
  },
  leading: {
    width: highlightRow.leading,
    alignItems: 'center',
  },
  label: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: LABEL_SIZE,
    lineHeight: t.typography.body.lineHeight,
  },
  value: {
    fontFamily: t.fontFamily,
    fontSize: VALUE_SIZE,
    lineHeight: t.typography.secondary.lineHeight,
  },
  selectedText: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
