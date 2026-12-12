import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet, type BottomSheetProps } from './BottomSheet';
import { FormGroup } from './FormGroup';
import { createStyles, spacing, useColors } from './tokens';

/**
 * The sheet every list of choices opens in (Home add, person, occasion and occasion type pickers;
 * owner, 2026-12-12): the shared `BottomSheet` with its rows in one `FormGroup` card. `above` sits
 * between the header and the card (the person picker's search). Screens pass rows only, no styles.
 */
export interface CardSheetProps extends BottomSheetProps {
  above?: ReactNode;
  /** Shown instead of the card when there are no rows (a search with no match). */
  emptyText?: string | null;
}

export function CardSheet({ above, emptyText, children, ...sheet }: CardSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  return (
    <BottomSheet {...sheet}>
      {above}
      {emptyText ? (
        // The sheet leaves `space6` + the bottom inset below its content and `space5` above this
        // line: the top padding makes up the difference, so the line is centred in the empty area.
        <View style={{ paddingTop: insets.bottom + spacing.space6 - spacing.space5 }}>
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.empty, { color: colors.textSecondary }]}
          >
            {emptyText}
          </Text>
        </View>
      ) : (
        <FormGroup>{children}</FormGroup>
      )}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  empty: {
    textAlign: 'center',
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
}));

export default CardSheet;
