// The words on the heroes' colours (Zaki, Dec 26), measured against the colours drawn behind them and
// not the page's: Home, a person's card, and an occasion's in dark.
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { HeroBlobs } from '@/components/BalanceHero';
import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import { OccasionHeroCard } from '@/features/occasions/OccasionHeroCard';
import { PersonHeroCard } from '@/features/persons/PersonHeroCard';
import i18n from '@/i18n';
import { colorsDark, colorsLight } from '@/theme/palette';
import { heroCard } from '@/theme/tokens';

const mockScheme = jest.fn<'light' | 'dark', []>(() => 'light');
jest.mock('react-native/Libraries/Utilities/useColorScheme', () => ({
  __esModule: true,
  default: () => mockScheme(),
}));
const INSET = 36;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 36, bottom: 0, left: 0, right: 0 }),
}));

/** A 360 dp phone. */
const WIDTH = 360;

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

/** The colour drawn at a point: the base, each blob over it, then the fade at the bottom. */
function colourAt(root: ReactTestInstance, base: string, x: number, y: number): Rgb {
  let color = rgb(base);
  for (const blob of root.findAllByType(RadialGradient)) {
    const { cx, cy, r } = blob.props as unknown as Record<'cx' | 'cy' | 'r', number>;
    const { stopColor, stopOpacity } = blob.findAllByType(Stop)[0].props;
    const near = Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r);
    color = over(color, rgb(String(stopColor)), Number(stopOpacity) * near);
  }
  // The blobs' own fade: Home's avatar has a gradient too.
  const { y1, y2 } = root.findByType(HeroBlobs).findByType(LinearGradient).props;
  const faded = Math.min(1, Math.max(0, (y - Number(y1)) / (Number(y2) - Number(y1))));
  return over(color, rgb(base), faded);
}

const colourOf = (root: ReactTestInstance, words: string) => {
  const shown = root
    .findAllByType(Text)
    .find((n) => ([] as unknown[]).concat(n.props.children)[0] === words)!;
  return rgb((StyleSheet.flatten(shown.props.style) as { color: string }).color);
};

let tree: ReactTestRenderer | null = null;
beforeAll(async () => {
  await i18n.changeLanguage('ar');
});
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

function draw(element: React.ReactElement, height: number): ReactTestInstance {
  act(() => {
    tree = create(element);
  });
  const layout = { nativeEvent: { layout: { width: WIDTH, height } } };
  const canvas = tree!.root
    .findByType(HeroBlobs)
    .findAll((n) => n.type === View && n.props.onLayout);
  act(() => canvas[0].props.onLayout(layout));
  return tree!.root;
}

const SCHEMES = ['light', 'dark'] as const;
/**
 * Each word with where it is drawn, in dp from the right edge and from the top: its point nearest
 * the colour's middle, the hardest to read. The bold greeting and the amounts are large text, where
 * 3:1 is enough; in dark they read at 4.5:1.
 */
type Place = [words: string, fromRight: number, y: number, least?: number];

test.each(SCHEMES)('%s: the words of Home read on its colours', (scheme) => {
  mockScheme.mockReturnValue(scheme);
  const large = scheme === 'light' ? 3 : 4.5;
  const base = { light: colorsLight, dark: colorsDark }[scheme].background;
  const root = draw(
    <HomeHeroCard greeting="أهلاً بيك، بهاء" name="بهاء" owedToMe={580000n} iOwe={500000n} />,
    316,
  );
  const places: Place[] = [
    ['أهلاً بيك، ', 20, INSET + 34, large],
    ['بهاء', 76, INSET + 34],
    ['ملخص حسابك', 20, INSET + 76],
    ['ليك فلوس', 33, INSET + 108],
    ['عليك فلوس', WIDTH - 33, INSET + 194],
    ['5,800', 20, INSET + 138, large],
    ['5,000', WIDTH - 20, INSET + 221, large],
  ];
  for (const [words, fromRight, y, least = 4.5] of places)
    expect(
      contrast(colourOf(root, words), colourAt(root, base, WIDTH - fromRight, y)),
    ).toBeGreaterThanOrEqual(least);
});

test.each(SCHEMES)('%s: the words of a person’s card read on its colours', (scheme) => {
  mockScheme.mockReturnValue(scheme);
  const root = draw(
    <PersonHeroCard
      name="أحمد"
      subtitle="ابن عمي"
      totals={{ paidMinor: 580000n, receivedMinor: 500000n }}
      currencyLabel="ج.م"
    />,
    254,
  );
  const places: Place[] = [
    ['ابن عمي', 20, 55],
    ['ليك فلوس', 33, 88],
    ['عليك فلوس', WIDTH - 33, 174],
    ['5,800', 20, 121],
    ['5,000', WIDTH - 20, 204],
  ];
  for (const [words, fromRight, y] of places)
    expect(
      contrast(colourOf(root, words), colourAt(root, heroCard[scheme].base, WIDTH - fromRight, y)),
    ).toBeGreaterThanOrEqual(4.5);
});

test('dark: the small words of an occasion read on its lightest colour', () => {
  mockScheme.mockReturnValue('dark');
  act(() => {
    tree = create(
      <OccasionHeroCard
        title="فرح محمد"
        subtitle="فرح"
        type="wedding"
        totalMinor={875000n}
        currencyLabel="ج.م"
      />,
    );
  });
  const { root } = tree!;
  const lightest = String(root.findByType(LinearGradient).findAllByType(Stop)[0].props.stopColor);
  for (const words of ['فرح', 'إجمالي المناسبة'])
    expect(contrast(colourOf(root, words), rgb(lightest))).toBeGreaterThanOrEqual(4.5);
});
