// Zaki, Dec 24: the words in the filter chips sat above the middle ("الكل (9)"), as the calendar's
// numbers did: Tajawal draws them high. The same in every chip, badge and segment.
import { StyleSheet, Text, useWindowDimensions, type ViewStyle } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import AboutScreen from '@/app/(app)/about';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { FilterChips } from '@/components/FilterChips';
import { OptionList } from '@/components/OptionList';
import { ReceiptDirectionTab } from '@/components/ReceiptCard';
import { SegmentedControl } from '@/components/SegmentedControl';
import i18n from '@/i18n';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ back: jest.fn(), push: jest.fn() }) }));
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
  // Beside an icon (Zaki, Dec 25).
  ['button with an icon', <Button key="6" label="شارك" icon="share" />, 15, true],
  ['its small size', <Button key="7" label="شارك" icon="share" size="compact" />, 13, true],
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

// Half as far as beside an icon: the words' own tails reach below the line (Zaki, Dec 26).
test("the sync card's small button: its words are lowered a little, in Arabic only", async () => {
  const button = <Button label="زامن" size="small" />;
  for (const fontScale of [1, 1.3]) {
    const [label] = await lifts(button, 'ar', fontScale);
    expect(label.fontSize).toBe(12);
    expect(label.move).toBeCloseTo(12 * fontScale * 0.06);
  }
  expect((await lifts(button, 'en', 1)).map((l) => l.move)).toEqual([0]);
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

test("About's three small lines sit level with their icons; a button with no icon stays", async () => {
  for (const [language, share] of [
    ['ar', 0.12],
    ['en', 0],
  ] as const) {
    const small = (await lifts(<AboutScreen />, language, 1.3)).filter((l) => l.fontSize === 12);
    expect(small).toHaveLength(3);
    for (const { move } of small) expect(move).toBeCloseTo(12 * 1.3 * share);
  }
  expect((await lifts(<Button label="حفظ" />, 'ar', 1)).map((l) => l.move)).toEqual([0]);
});
