import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from './Card';
import { hairlineWidth, useColors } from './tokens';

/** Children with a hairline divider between each two: the rows of one card. */
export function GroupRows({ children }: { children: ReactNode }) {
  const colors = useColors();
  return Children.toArray(children).map((child, index) => (
    <Fragment key={index}>
      {index > 0 ? (
        <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
      ) : null}
      {child}
    </Fragment>
  ));
}

/**
 * Shared grouped surface (DESIGN.md §6, §10 "Grouped form surface"; Stitch `add_edit_person`,
 * `persons_list_canonical`): one `Card` with dividers between its children — no card per row, no
 * border. Used for grouped form fields and grouped rows.
 */
export function FormGroup({ children }: { children: ReactNode }) {
  return (
    <Card>
      <GroupRows>{children}</GroupRows>
    </Card>
  );
}
