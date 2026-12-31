// Zaki, Dec 24: the words in pills and chips sat above the middle ("الكل (9)"), as the calendar's
// numbers did: Tajawal draws them high. The same in every chip, badge and segment.
import {
  StyleSheet,
  Text,
  TextInput as RNTextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { AppHeader } from '@/components/AppHeader';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { CountedTitle } from '@/components/CountedTitle';
import { FilterPill } from '@/components/FilterSheet';
import { OptionList } from '@/components/OptionList';
import { ReceiptDirectionTab } from '@/components/ReceiptCard';
import { SegmentedControl } from '@/components/SegmentedControl';
import { hasDeepTail } from '@/components/opticalCentring';
import { SettingsRow } from '@/components/SettingsRow';
import { TextInput } from '@/components/TextInput';
import { PreferenceRow } from '@/features/settings/PreferenceRow';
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
  ['filter pill', <FilterPill key="1" label="عليك" onClear={noop} />, 12, true],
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
  // The Settings and + sheet rows: the words are lowered, not the icons lifted (Zaki, Dec 28).
  ['row with an icon', <SettingsRow key="8" icon="import" label="استيراد" />, 15, true],
  ['row with no icon', <SettingsRow key="9" label="استيراد" onPress={noop} />, 15, true],
  ['preference row', <PreferenceRow key="10" label="المظهر" control={null} />, 15, true],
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
      options={[{ value: 'a', label: 'الأحدث', tag: 'مستخدم' }]}
      selected={null}
      onSelect={noop}
    />
  );
  // The row's own label comes down onto its letters' body, level with the tick.
  const [label, tag] = (await lifts(list, 'ar', 1)).map((l) => l.move);
  expect(label).toBeCloseTo(15 * 0.56 * 0.16);
  expect(tag).toBeCloseTo(12 * 0.12);
  const tab = await lifts(<ReceiptDirectionTab {...direction} />, 'ar', 1);
  expect(tab.map((l) => l.move)).toEqual([13 * 0.75 * 0.16, 13 * 0.75 * 0.16]);
});

test.each([
  ['default', <Button key="d" label="حفظ" />, 15],
  ['compact', <Button key="c" label="حفظ" size="compact" />, 13],
])('a %s button with no icon: its words come down to the middle', async (_, el, size) => {
  const [label] = await lifts(el, 'ar', 1);
  expect(label.move).toBeCloseTo(size * 0.12);
  expect((await lifts(el, 'en', 1)).map((l) => l.move)).toEqual([0]);
});

// Zaki's tester (Dec 31): «نوع المناسبة», «زفاف / فرح» ended up 6 px under the middle.
test('a word with a deep tail stays where it is', async () => {
  for (const words of ['نوع المناسبة', 'زفاف / فرح', 'تاريخ المناسبة', 'الدعم والمساعدة']) {
    expect(hasDeepTail(words)).toBe(true);
  }
  // The same letters inside a word, or letters that only dip a little.
  for (const words of ['المعاملات', 'تعديل', 'حذف', 'خطوبة', 'الخصوصية', 'إلغاء']) {
    expect(hasDeepTail(words)).toBe(false);
  }
  expect((await lifts(<Button label="رجوع" />, 'ar', 1)).map((l) => l.move)).toEqual([0]);
});

// Zaki, Dec 31: «المعاملات» sat above its badge and the buttons on the same row.
test("a list's title comes down beside its badge, and the number stays centred", async () => {
  const title = <CountedTitle title="المعاملات" count={3} />;
  const moves = (await lifts(title, 'ar', 1)).map((l) => l.move);
  expect(moves[0]).toBeCloseTo(15 * 0.12);
  expect(moves[1]).toBeCloseTo(12 * 0.16);
  expect((await lifts(title, 'en', 1)).map((l) => l.move)).toEqual([0, 0]);
});

// A field's words come down only beside something on their line (Zaki, Dec 31).
test.each([
  [
    'beside an icon',
    <TextInput key="a" presentation="grouped" leadingIcon="user" label="الاسم" />,
    1,
  ],
  ['alone', <TextInput key="b" presentation="grouped" label="الاسم" />, 0],
  [
    'a note, whose icon sits on the first line',
    <TextInput key="c" presentation="grouped" leadingIcon="note" multiline label="ملاحظات" />,
    0,
  ],
])('a field %s', async (_, el, beside) => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 1 });
  await act(async () => {
    tree = create(el);
  });
  const style = StyleSheet.flatten(tree.root.findByType(RNTextInput).props.style) as ViewStyle;
  const move = (style.transform as { translateY: number }[] | undefined)?.[0].translateY ?? 0;
  expect(move).toBeCloseTo(beside * 15 * 0.12);
  await act(async () => tree.unmount());
});

test.each([
  ['ar', ['11%']],
  ['en', []],
])("a tab screen's title comes down by a share of its height (%s)", async (language, shifts) => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale: 1 });
  await act(async () => void (await i18n.changeLanguage(language)));
  await act(async () => {
    tree = create(<AppHeader variant="root" title="الأشخاص" />);
  });
  const found = tree.root
    .findAll((n) => n.type === View)
    .flatMap((n) => (StyleSheet.flatten(n.props.style) as ViewStyle | undefined)?.transform ?? [])
    .map((t) => (t as { translateY: string }).translateY);
  expect(found).toEqual(shifts);
  await act(async () => tree.unmount());
});

// Zaki, Dec 31 (205-note-icon.png): a note's icon sat under its words.
test.each([
  ['ar', 1, -2],
  ['ar', 1.3, 0.4],
  ['en', 1, 0],
])("a note's icon meets its first line (%s, text size %s)", async (language, fontScale, shift) => {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
  await act(async () => void (await i18n.changeLanguage(language)));
  await act(async () => {
    tree = create(
      <TextInput presentation="grouped" leadingIcon="note" multiline label="ملاحظات" />,
    );
  });
  const box = tree.root.findAll((n) => n.type === View && n.props.testID === 'field-icon')[0];
  const style = StyleSheet.flatten(box.props.style) as ViewStyle;
  const [move] = style.transform as { translateY: number }[];
  expect(move.translateY).toBeCloseTo(shift);
  await act(async () => tree.unmount());
});

test('an add sheet row comes down as far as the selected tab; a deep tail stays', async () => {
  const row = (label: string) => (
    <SettingsRow likeTab icon="userPlus" label={label} onPress={noop} />
  );
  const [added] = await lifts(row('إضافة شخص'), 'ar', 1);
  expect(added.move).toBeCloseTo(15 * 0.16 * 1.2);
  const [tail] = await lifts(row('إضافة مبلغ'), 'ar', 1);
  expect(tail.move).toBe(0);
  expect((await lifts(row('Add person'), 'en', 1))[0]!.move).toBe(0);
});
