import { BottomSheet, type BottomSheetProps } from './BottomSheet';
import { GroupRows } from './FormGroup';
import { StateView } from './StateView';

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
  return (
    <BottomSheet {...sheet}>
      {emptyText ? (
        <StateView compact icon="search" title={emptyText} />
      ) : sheet.scrolls === false ? (
        // One child that scrolls by itself and divides its own rows.
        children
      ) : (
        <GroupRows>{children}</GroupRows>
      )}
    </BottomSheet>
  );
}
