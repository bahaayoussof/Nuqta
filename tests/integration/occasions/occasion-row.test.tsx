// The Occasions tab's row and the card on top (Zaki's drawing 8, Dec 25): the whole date, and the
// occasion's total over the number of its transactions; neither when there are none.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/Icon';
import { OccasionListHero } from '@/features/occasions/OccasionListHero';
import { OccasionRow } from '@/features/occasions/OccasionRow';

let mockWindow = { width: 360, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ height: 800, scale: 3, ...mockWindow }),
}));

const base = {
  title: 'فرح أحمد',
  type: 'زفاف / فرح',
  date: '15 ديسمبر 2026' as string | null,
  totalMinor: 1850050n,
  count: 12,
  countLabel: '12 معاملة',
  onPress: jest.fn(),
};
let tree: ReactTestRenderer | undefined;
const render = (el: React.ReactElement) => {
  act(() => {
    tree = create(el);
  });
  return tree!;
};
afterEach(() => {
  act(() => tree?.unmount());
  mockWindow = { width: 360, fontScale: 1 };
});
const texts = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((n) => n.props.children);
const label = (r: ReactTestRenderer) =>
  r.root.find((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button').props
    .accessibilityLabel;

describe('the row', () => {
  test('the total over the count; a screen reader hears what each number is', () => {
    const r = render(<OccasionRow {...base} />);
    expect(texts(r)).toEqual([
      'فرح أحمد',
      '•',
      'زفاف / فرح',
      '•',
      '15 ديسمبر 2026',
      '18,500.50',
      '12 معاملة',
    ]);
    expect(label(r)).toBe(
      'فرح أحمد, زفاف / فرح, 15 ديسمبر 2026, إجمالي المناسبة 18,500.50 ج.م, 12 معاملة',
    );
  });

  test('no type icon: the arrow is the only one', () => {
    const r = render(<OccasionRow {...base} />);
    expect(r.root.findAllByType(Icon).map((n) => n.props.name)).toEqual(['chevronLeft']);
  });

  test('no transactions: no zero and no count', () => {
    const r = render(<OccasionRow {...base} count={0} totalMinor={0n} date={null} />);
    expect(texts(r)).toEqual(['فرح أحمد', '•', 'زفاف / فرح']);
    expect(label(r)).toBe('فرح أحمد, زفاف / فرح, مفيش معاملات لسه');
  });

  test('the date can drop under the type, and the first dot of a line falls outside', () => {
    const r = render(<OccasionRow {...base} />);
    const host = (match: (s: Record<string, unknown>) => boolean) =>
      r.root.findAll(
        (n) => typeof n.type === 'string' && match(StyleSheet.flatten(n.props.style) ?? {}),
      );
    const parts = host((s) => s.flexWrap === 'wrap');
    expect(parts).toHaveLength(1);
    const dot = StyleSheet.flatten(r.root.findAllByType(Text)[1].props.style);
    expect(StyleSheet.flatten(parts[0].props.style).marginStart).toBe(-(dot.width as number));
    expect(host((s) => s.overflow === 'hidden')).toHaveLength(1);
    // Nothing but a very long name is ever cut.
    expect(r.root.findAllByType(Text).filter((n) => n.props.numberOfLines)).toHaveLength(1);
  });

  // The total stays beside the date while the date has room for one line, else it goes under it.
  test.each([
    [360, 1, 1850000n, false],
    [360, 1.3, 30025000n, false],
    [360, 1, 123456750n, false],
    [360, 1.3, 123456750n, false],
    [309, 1.3, 1850000n, false],
    [309, 1.3, 123456750n, true],
    [360, 2, 1850000n, true],
  ])('%d wide at %d, %d: under the date %s', (width, fontScale, totalMinor, under) => {
    mockWindow = { width, fontScale };
    const r = render(<OccasionRow {...base} totalMinor={totalMinor} />);
    const count = r.root.findAllByType(Text).at(-1)!;
    let box = count.parent!;
    while (StyleSheet.flatten(box.props.style) === undefined) box = box.parent!;
    expect(StyleSheet.flatten(box.props.style).flexDirection).toBe(under ? 'row' : undefined);
  });
});

describe('the card on top', () => {
  test('why it is there, the occasion, its total and count', () => {
    const r = render(<OccasionListHero {...base} icon="calendar" label="المناسبة الجاية" />);
    expect(texts(r)).toEqual([
      'المناسبة الجاية',
      'فرح أحمد',
      '•',
      'زفاف / فرح',
      '•',
      '15 ديسمبر 2026',
      '18,500.50',
      '12 معاملة',
    ]);
    expect(r.root.findByType(Icon).props.name).toBe('calendar');
    expect(label(r)).toContain('المناسبة الجاية, فرح أحمد');
    act(() => r.root.findByType(OccasionListHero).props.onPress());
    expect(base.onPress).toHaveBeenCalled();
  });

  test('no transactions: says so, with no zero', () => {
    const r = render(
      <OccasionListHero {...base} icon="calendar" label="آخر مناسبة" count={0} totalMinor={0n} />,
    );
    expect(texts(r).at(-1)).toBe('مفيش معاملات لسه');
    expect(texts(r)).not.toContain('0');
  });
});
