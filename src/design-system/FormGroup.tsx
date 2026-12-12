import { Children, Fragment, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { hairlineWidth, radius, useCardShadow, useColors } from './tokens';

/**
 * Shared grouped surface (DESIGN.md §6, §10 "Grouped form surface"; Stitch `add_edit_person`,
 * `persons_list_canonical`): one `surface` container with subtle elevation and dividers between
 * its children — no card per row, no border. Used for grouped form fields and grouped rows.
 */
export function FormGroup({ children }: { children: ReactNode }) {
  const colors = useColors();
  const shadow = useCardShadow();
  const items = Children.toArray(children);

  return (
    <View
      style={[
        styles.surface,
        {
          backgroundColor: colors.surface,
          ...shadow,
        },
      ]}
    >
      {items.map((child, index) => (
        <Fragment key={index}>
          {index > 0 ? (
            <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
          ) : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
});

export default FormGroup;
