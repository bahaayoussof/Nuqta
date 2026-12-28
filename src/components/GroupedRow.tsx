import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  elevation,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/theme/tokens';

/** Room around a row for its shadow (`elevation1`: 4 px down, 16 px blur). */
const SIDE = spacing.space4; // = the lists' horizontal content padding
const END = spacing.space6;

/**
 * One row of a virtualized grouped list (DESIGN.md §10 "Grouped form surface", §6 Elevation
 * guidance): reads as ONE `surface` group — radius `lg`, subtle `elevation1`, subtle dividers, no
 * card per row — although every row is its own FlatList cell, so there is no shared container to
 * carry the shadow (`FormGroup` needs all children mounted). Each row carries the shadow and its
 * cell clips it at the inner edges: only the group's outer sides, the first row's top and the last
 * row's bottom show it. The cell's extra room is laid out under its neighbours (negative margins)
 * and passes touches through, so the list layout does not change.
 */
export function GroupedRow({
  first,
  last,
  divider = true,
  children,
}: {
  first: boolean;
  last: boolean;
  /** False when the row draws its own separation (an occasion's transactions, in their box). */
  divider?: boolean;
  children: ReactNode;
}) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];

  return (
    <View
      pointerEvents="box-none"
      style={[styles.cell, first && styles.cellFirst, last && styles.cellLast]}
    >
      <View
        style={[
          styles.surface,
          {
            backgroundColor: colors.surface,
            shadowColor: shadow.shadowColor,
            shadowOffset: shadow.shadowOffset,
            shadowOpacity: shadow.shadowOpacity,
            shadowRadius: shadow.shadowRadius,
            elevation: shadow.elevation,
          },
          first && styles.first,
          last && styles.last,
        ]}
      >
        {first || !divider ? null : (
          <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
        )}
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cell: {
    overflow: 'hidden',
    marginHorizontal: -SIDE,
    paddingHorizontal: SIDE,
  },
  cellFirst: {
    marginTop: -END,
    paddingTop: END,
  },
  cellLast: {
    marginBottom: -END,
    paddingBottom: END,
  },
  surface: {
    overflow: 'hidden',
  },
  first: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  last: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
});
