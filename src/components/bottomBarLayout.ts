import type { BoldIconName } from './Icon';
import { icon as iconTokens } from '@/theme/tokens';

/** Sizes of the bar's tabs, shared by the bar and its layout. */
export const BAR_TAB = {
  /** The box an icon sits in: the icon alone is this big, the one in the pill a bit smaller. */
  iconBox: 26,
  /** Between the pill's ends and what is in it. */
  pillPadding: 12,
  /** Between the icon and the name. */
  gap: 6,
};

/** The empty room at the left and right of each Bold drawing, of its 24: read from its paths. */
const BOLD_SIDES: Record<BoldIconName, readonly [left: number, right: number]> = {
  home: [2, 2],
  users: [2, 3],
  bill: [3, 3],
  confetti: [3, 1.25],
  settings: [3, 2],
};
/** The room a name leaves past its own letters at the pill's end, measured on the phone. */
const NAME_SIDE = { ltr: 0, rtl: 1 };

/**
 * How far the selected icon and name move toward the icon's end of the pill, so that what is drawn
 * is in its middle: an icon leaves empty room beside its drawing, a name hardly any (Zaki, Dec 31).
 */
export function inkShift(icon: BoldIconName, rtl: boolean) {
  const drawn = iconTokens.size;
  const beside = (BAR_TAB.iconBox - drawn) / 2 + (BOLD_SIDES[icon][rtl ? 1 : 0] * drawn) / 24;
  return (beside - NAME_SIDE[rtl ? 'rtl' : 'ltr']) / 2;
}

export interface TabPlace {
  /** The width of the tab's touch target. */
  width: number;
  /** From the row's left edge to the icon's box. */
  iconX: number;
  /** From the row's left edge to the middle of the name. */
  labelMiddle: number;
}

/**
 * Where everything in the bar goes: the selected tab is as wide as its pill, the others share what
 * is left, each with its icon in the middle. Positions are from the left edge in both directions,
 * because they drive transforms, which do not mirror themselves in Arabic.
 */
export function barLayout({
  width,
  labelWidths,
  selected,
  rtl,
  shift = 0,
}: {
  width: number;
  labelWidths: number[];
  selected: number;
  rtl: boolean;
  /** What the selected tab's `inkShift` gives: the pill stays, its icon and name move. */
  shift?: number;
}) {
  const { iconBox, pillPadding, gap } = BAR_TAB;
  const count = labelWidths.length;
  const pillWidth = 2 * pillPadding + iconBox + gap + labelWidths[selected];
  const slot = (width - pillWidth) / Math.max(count - 1, 1);
  const mirror = (start: number, size: number) => (rtl ? width - start - size : start);
  const tabs: TabPlace[] = labelWidths.map((labelWidth, index) => {
    const start = index <= selected ? index * slot : (index - 1) * slot + pillWidth;
    const size = index === selected ? pillWidth : slot;
    const iconStart = start + (index === selected ? pillPadding - shift : (slot - iconBox) / 2);
    return {
      width: size,
      iconX: mirror(iconStart, iconBox),
      labelMiddle: mirror(iconStart + iconBox + gap, labelWidth) + labelWidth / 2,
    };
  });
  return { pill: { x: mirror(selected * slot, pillWidth), width: pillWidth }, tabs };
}
