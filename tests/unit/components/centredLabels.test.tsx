// Zaki, Dec 24: the words in the filter chips sat above the middle ("الكل (9)"), as the calendar's
// numbers did: Tajawal draws them high. The same in every chip, badge and segment.
import { StyleSheet, Text, useWindowDimensions, type ViewStyle } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Badge } from '@/components/Badge';
import { FilterChips } from '@/components/FilterChips';
import { OptionList } from '@/components/OptionList';
import { ReceiptDirectionTab, TransactionDirectionSegment } from '@/components/ReceiptCard';
import { SegmentedControl } from '@/components/SegmentedControl';
import i18n from '@/i18n';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const noop = () => undefined;
const options = [
  { value: 'a', label: 'الكل (9)' },
  { value: 'b', label: 'عليك (2)' },
];
const direction = {
  value: 'PAID',
  onChange: noop,
  receivedLabel: 'استلمت',
  paidLabel: 'دفعت',
} as const;

/** What each is, its element, its font size, and whether it grows with the phone's font size. */
const PILLS: [string, React.ReactElement, number, boolean][] = [
  [
    'filter chips',
    <FilterChips key="1" options={options} selected="a" onSelect={noop} />,
    12,
    true,
  ],
  ['badge', <Badge key="2" label="3 معاملات" tone="info" />, 12, true],
  ['summary badge', <Badge key="3" label="عليك" tone="paid" size="summary" />, 13, true],
  [
    'segments',
    <SegmentedControl key="4" options={options} selected="a" onSelect={noop} />,
    13,
    true,
  ],
  [
    'settings segments',
    <SegmentedControl key="5" size="compact" options={options} selected="a" onSelect={noop} />,
    13,
    false,
  ],
  ['received / paid', <TransactionDirectionSegment key="6" {...direction} />, 13.5, true],
];

let tree: ReactTestRenderer;
async function lifts(element: React.ReactElement, language: string, fontScale: number) {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
  await act(async () => void (await i18n.changeLanguage(language)));
  await act(async () => {
    tree = create(element);
  });
  const found = tree.root.findAllByType(Text).map((n) => {
    const style = StyleSheet.flatten(n.props.style) as ViewStyle & { fontSize: number };
    const move = (style.transform as { translateY: number }[] | undefined)?.[0].translateY ?? 0;
    return { fontSize: style.fontSize, move };
  });
  await act(async () => tree.unmount());
  return found;
}
afterEach(() => act(async () => void (await i18n.changeLanguage('ar'))));

test.each(PILLS)('%s: every label is lowered alike, chosen or not', async (_, el, size, grows) => {
  for (const fontScale of [1, 1.3]) {
    const labels = await lifts(el, 'ar', fontScale);
    expect(labels.length).toBeGreaterThan(0);
    for (const { fontSize, move } of labels) {
      expect(fontSize).toBe(size);
      expect(move).toBeCloseTo(size * (grows ? fontScale : 1) * 0.12);
    }
  }
  // The phone's own font, used in English, is centred already.
  for (const { move } of await lifts(el, 'en', 1.3)) expect(move).toBe(0);
});

test('the tag in a list of options and the tab on the receipt', async () => {
  const list = (
    <OptionList
      options={[{ value: 'a', label: 'الاسم', tag: 'مستخدم' }]}
      selected={null}
      onSelect={noop}
    />
  );
  // The row's own label is not in a box: it stays.
  expect((await lifts(list, 'ar', 1)).map((l) => l.move)).toEqual([0, 12 * 0.75 * 0.16]);
  const tab = await lifts(<ReceiptDirectionTab {...direction} />, 'ar', 1);
  expect(tab.map((l) => l.move)).toEqual([13 * 0.75 * 0.16, 13 * 0.75 * 0.16]);
});
