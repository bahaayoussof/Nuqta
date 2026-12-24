// Zaki, Dec 24: how many transactions, in a small badge beside the title, not in brackets.
// The badge has the look of the search and sort buttons on its row: a rounded square.
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CountedTitle } from '@/components/CountedTitle';
import i18n from '@/i18n';
import { colorsLight } from '@/theme/palette';

const mockScheme = jest.fn(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme(),
}));
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(() => ({ width: 390, height: 800, scale: 2, fontScale: 1 })),
}));

let tree: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  mockScheme.mockReturnValue('light');
});
const show = (count: number) => {
  act(() => {
    tree = create(<CountedTitle title="سجل المعاملات" count={count} />);
  });
  const root = tree!.root;
  return {
    texts: root.findAllByType(Text).map((n) => String(n.props.children)),
    spoken: root.findAllByType(View)[0].props.accessibilityLabel as string,
    badges: root
      .findAllByType(View)
      .map((n) => StyleSheet.flatten(n.props.style))
      .filter((st) => st.borderWidth === 1),
  };
};

test.each([
  [1, '1'],
  [6, '6'],
  [213, '213'],
  [1250, '1,250'],
])('%s: the number alone in the badge, spoken with the title', (count, number) => {
  const { texts, spoken, badges } = show(count);
  expect(texts).toEqual(['سجل المعاملات', number]);
  expect(spoken).toBe(`سجل المعاملات, ${number}`);
  expect(badges).toHaveLength(1);
  // It grows with the text and the digits: no fixed height or width.
  expect(badges[0].height ?? badges[0].width).toBeUndefined();
});

test('nothing beside the title when there are none', () => {
  expect(show(0)).toEqual({ texts: ['سجل المعاملات'], spoken: 'سجل المعاملات', badges: [] });
});

// The fill and border written in the two pages for their buttons.
test.each([
  ['light', colorsLight.surface, colorsLight.borderDefault],
  ['dark', 'rgba(255, 255, 255, 0.045)', 'rgba(255, 255, 255, 0.07)'],
])('%s: the buttons’ fill, border and corners', (scheme, backgroundColor, borderColor) => {
  mockScheme.mockReturnValue(scheme);
  const [badge] = show(6).badges;
  expect(badge).toMatchObject({ backgroundColor, borderColor, borderWidth: 1 });
  // The same share of the height as 14 of 44 on the buttons, so never a circle.
  const share = Number(badge.borderRadius) / Number(badge.minWidth);
  expect(Math.abs(share - 14 / 44)).toBeLessThan(0.03);
});

test('a square for one digit, also at a large text size', () => {
  expect(show(6).badges[0].minWidth).toBe(24); // 16 of line, 3 + 1 above and below
  act(() => tree?.unmount());
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1.3 });
  expect(show(6).badges[0].minWidth).toBeCloseTo(16 * 1.3 + 8);
});

test('the number is lowered to the middle only in Tajawal, which draws it high', async () => {
  const shift = () => StyleSheet.flatten(tree!.root.findAllByType(Text)[1].props.style).transform;
  show(6);
  expect(shift()).toHaveLength(1);
  act(() => tree?.unmount());
  await act(async () => void (await i18n.changeLanguage('en')));
  show(6);
  expect(shift()).toBeUndefined();
  act(() => tree?.unmount());
  tree = null;
  await i18n.changeLanguage('ar');
});
