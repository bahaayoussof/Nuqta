// Zaki, Dec 31: Arabic words kept sitting above the icon beside them, screen after screen.
import { StyleSheet, Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { IconWords, type IconWordsProps } from '@/components/IconWords';
import i18n from '@/i18n';

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: jest.fn(),
}));

let tree: ReactTestRenderer;
async function draw(props: Partial<IconWordsProps> = {}, { language = 'ar', fontScale = 1 } = {}) {
  jest
    .mocked(useWindowDimensions)
    .mockReturnValue({ width: 360, height: 800, scale: 3, fontScale });
  await act(async () => void (await i18n.changeLanguage(language)));
  await act(async () => {
    tree = create(
      <IconWords style={{ fontSize: 15 }} {...props}>
        {props.children ?? 'تصدير'}
      </IconWords>,
    );
  });
  const style = StyleSheet.flatten(tree.root.findByType(Text).props.style) as ViewStyle;
  return (style.transform as { translateY: number }[] | undefined)?.[0].translateY ?? 0;
}
afterEach(async () => {
  await act(async () => tree.unmount());
  await act(async () => void (await i18n.changeLanguage('ar')));
});

test('the words come down by the size their own style gives, in Arabic only', async () => {
  expect(await draw()).toBeCloseTo(15 * 0.12);
  expect(await draw({ style: [{ fontSize: 15 }, { fontSize: 12 }] })).toBeCloseTo(12 * 0.12);
  expect(await draw({}, { fontScale: 1.3 })).toBeCloseTo(15 * 1.3 * 0.12);
  expect(await draw({ allowFontScaling: false }, { fontScale: 1.3 })).toBeCloseTo(15 * 0.12);
  expect(await draw({}, { language: 'en' })).toBe(0);
});

test('with a line under them they stay', async () => {
  expect(await draw({ stacked: true })).toBe(0);
});

test('words with a deep tail stay only where the screen asks for it', async () => {
  expect(await draw({ keepDeepTail: true, children: 'نوع المناسبة' })).toBe(0);
  expect(await draw({ keepDeepTail: true })).toBeCloseTo(15 * 0.12);
  expect(await draw({ children: 'نوع المناسبة' })).toBeCloseTo(15 * 0.12);
});

test('the icon and the end are drawn around the words, with no box of its own', async () => {
  await draw({ icon: <View testID="before" />, end: <View testID="after" /> });
  const drawn = tree.toJSON() as { type: string; props: { testID?: string } }[];
  expect(drawn.map((n) => n.props.testID ?? n.type)).toEqual(['before', 'Text', 'after']);
});
