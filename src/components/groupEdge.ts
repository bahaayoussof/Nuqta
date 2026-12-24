import { createContext, useContext } from 'react';

import { radius } from '@/theme/tokens';

/**
 * Which edges of its card a grouped row touches. `GroupRows` sets it for each row; a row on its
 * own in a card (a sheet with one input) touches every edge, so that is the default.
 */
export const GroupEdge = createContext<{ first: boolean; last: boolean }>({
  first: true,
  last: true,
});

/**
 * Corner radii for a grouped row that draws its own frame (a grouped input's or selector's
 * background and focus/error border): the card's own radius where the row meets the card's
 * corners, so the card's clip follows the frame exactly and its corners stay closed (owner,
 * 2026-12-22), and the row's usual `md` radius between rows.
 */
export function useGroupEdgeRadii() {
  const { first, last } = useContext(GroupEdge);
  const top = first ? radius.lg : radius.md;
  const bottom = last ? radius.lg : radius.md;
  return {
    borderTopLeftRadius: top,
    borderTopRightRadius: top,
    borderBottomLeftRadius: bottom,
    borderBottomRightRadius: bottom,
  };
}
