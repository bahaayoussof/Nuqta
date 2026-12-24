import { Children, Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from './Card';
import { GroupEdge } from './groupEdge';
import { hairlineWidth, useColors } from '@/theme/tokens';

/**
 * Children with a hairline divider between each two: the rows of one card. Each row knows whether
 * it is the card's first or last (`GroupEdge`), for rows that round their own frame to the card.
 */
export function GroupRows({ children }: { children: ReactNode }) {
  const colors = useColors();
  const rows = Children.toArray(children);
  return rows.map((child, index) => (
    <Fragment key={index}>
      {index > 0 ? (
        <View style={{ height: hairlineWidth, backgroundColor: colors.divider }} />
      ) : null}
      <GroupEdge.Provider value={{ first: index === 0, last: index === rows.length - 1 }}>
        {child}
      </GroupEdge.Provider>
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
