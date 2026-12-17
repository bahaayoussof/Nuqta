import { Text } from 'react-native';

import { BottomSheet, type BottomSheetProps } from './BottomSheet';
import { GroupRows } from './FormGroup';
import { createStyles, spacing, useColors } from './tokens';

/**
 * The sheet every list of choices opens in (Home add, person, occasion and occasion type pickers;
 * owner, 2026-12-12): the shared `BottomSheet` with its rows, divided, in the sheet's card. `above`
 * sits between the header and the card (the person picker's search). Screens pass rows only, no
 * styles.
 */
export interface CardSheetProps extends BottomSheetProps {
  /** Shown in the card instead of the rows when there are none (a search with no match). */
  emptyText?: string | null;
}

export function CardSheet({ emptyText, children, ...sheet }: CardSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <BottomSheet {...sheet}>
      {emptyText ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.empty, { color: colors.textSecondary }]}
        >
          {emptyText}
        </Text>
      ) : (
        <GroupRows>{children}</GroupRows>
      )}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  empty: {
    textAlign: 'center',
    paddingVertical: spacing.space6,
    paddingHorizontal: spacing.space4,
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));
