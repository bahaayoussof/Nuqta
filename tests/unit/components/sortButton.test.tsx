// The small buttons beside a list's title (Zaki, Dec 25).
import { LIST_BUTTON, listButtonSlop } from '@/components/SortButton';

test.each([true, false])('rtl %s: the sides that meet share the gap, each is 44 wide', (rtl) => {
  const search = listButtonSlop('end', rtl); // sort is after it
  const sort = listButtonSlop('start', rtl); // search is before it
  const [left, right] = rtl ? [sort, search] : [search, sort];
  expect(Number(left.right) + Number(right.left)).toBe(LIST_BUTTON.gap);
  for (const slop of [search, sort, listButtonSlop(null, rtl)]) {
    expect(LIST_BUTTON.size + Number(slop.left) + Number(slop.right)).toBe(44);
    expect(LIST_BUTTON.size + Number(slop.top) + Number(slop.bottom)).toBe(44);
  }
});

test('alone, the touch area is even on all sides', () => {
  expect(listButtonSlop(null, true)).toEqual({ top: 6, bottom: 6, left: 6, right: 6 });
});
