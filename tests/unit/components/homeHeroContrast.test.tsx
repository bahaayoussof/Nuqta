// Home's words on its colours, in dark (Zaki, Dec 26: "ارسم الكلام أفتح"). They sit on the green at
// its strongest, so they are measured against the colours drawn behind them and not the page's.
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { HeroBlobs } from '@/components/BalanceHero';
import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import i18n from '@/i18n';
import { colorsDark } from '@/theme/palette';

jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => 'dark',
}));
const INSET = 36;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 36, bottom: 0, left: 0, right: 0 }),
}));

/** The hero on a 360 dp phone. */
const WIDTH = 360;
const HEIGHT = 316;

type Rgb = number[];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const over = (back: Rgb, front: Rgb, alpha: number) =>
  back.map((v, i) => v * (1 - alpha) + front[i] * alpha);
const luminance = (color: Rgb) => {
  const [r, g, b] = color
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
};

/** The colour drawn at a point: the page, each blob over it, then the fade at the bottom. */
function colourAt(root: ReactTestInstance, x: number, y: number): Rgb {
  let color = rgb(colorsDark.background);
  for (const blob of root.findAllByType(RadialGradient)) {
    const { cx, cy, r } = blob.props as unknown as Record<'cx' | 'cy' | 'r', number>;
    const { stopColor, stopOpacity } = blob.findAllByType(Stop)[0].props;
    const near = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r);
    color = over(color, rgb(String(stopColor)), Number(stopOpacity) * near);
  }
  const { y1, y2 } = root.findByType(LinearGradient).props;
  const faded = Math.min(1, Math.max(0, (y - Number(y1)) / (Number(y2) - Number(y1))));
  return over(color, rgb(colorsDark.background), faded);
}

let tree: ReactTestRenderer;
beforeAll(async () => {
  await i18n.changeLanguage('ar');
  act(() => {
    tree = create(
      <HomeHeroCard greeting="أهلاً بيك، بهاء" name="بهاء" owedToMe={580000n} iOwe={500000n} />,
    );
  });
  const layout = { nativeEvent: { layout: { width: WIDTH, height: HEIGHT } } };
  const canvas = tree.root
    .findByType(HeroBlobs)
    .findAll((n) => n.type === View && n.props.onLayout);
  act(() => canvas[0].props.onLayout(layout));
});
afterAll(() => act(() => tree.unmount()));

// Where each one is drawn, in dp from the right edge and from the top; the point nearest the
// green's middle is the hardest to read.
test.each([
  ['أهلاً بيك، ', 20, INSET + 34],
  ['بهاء', 76, INSET + 34],
  ['ملخص حسابك', 20, INSET + 76],
  ['ليك فلوس', 33, INSET + 108],
  ['عليك فلوس', WIDTH - 90, INSET + 194],
])('%s reads at 4.5:1 on the colours behind it', (words, fromRight, y) => {
  const shown = tree.root
    .findAllByType(Text)
    .find((n) => ([] as unknown[]).concat(n.props.children)[0] === words)!;
  const { color } = StyleSheet.flatten(shown.props.style) as { color: string };
  expect(contrast(rgb(color), colourAt(tree.root, WIDTH - fromRight, y))).toBeGreaterThanOrEqual(
    4.5,
  );
});
