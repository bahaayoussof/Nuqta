// Spec 009 FR-009: the active tab draws Bold, every other tab (coming-soon Settings included)
// draws Broken; labels, selected and disabled states are unchanged. Solar is stubbed by
// tests/mocks/solar{Broken,Bold}.js, so each drawing renders as a host element named after it.
import { BlurView } from 'expo-blur';
import { AccessibilityInfo, Animated, PixelRatio, Platform, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
import * as IconModule from '@/components/Icon';
import { BAR_TAB, barLayout } from '@/components/bottomBarLayout';
import { screenTransition } from '@/components/screenTransition';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let mockWindow = { width: 360, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ height: 800, scale: 3, ...mockWindow }),
}));

const NAMES: BottomTabName[] = ['home', 'persons', 'transactions', 'occasions', 'settings'];
const onPress = () => {};

const bar = (selected: BottomTabName, comingSoon?: BottomTabName) => (
  <BottomNavigation
    tabs={NAMES.map((name) => ({
      name,
      selected: name === selected,
      onPress,
      comingSoon: name === comingSoon,
    }))}
  />
);

const tabNodes = (r: ReactTestRenderer) =>
  r.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab');

/** The names a person sees: the others are drawn clear. */
function shownNames(r: ReactTestRenderer): string[] {
  return r.root.findAllByType(Text).flatMap((text) => {
    let node = text.parent;
    while (node && StyleSheet.flatten(node.props.style)?.opacity === undefined) node = node.parent;
    const { opacity } = StyleSheet.flatten(node!.props.style);
    return Number(JSON.stringify(opacity)) > 0 ? [text.props.children as string] : [];
  });
}

const render = async (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  await act(async () => void (r = create(element)));
  return r;
};

test('active tab is Bold, the rest Broken; labels and states unchanged', async () => {
  const r = await render(bar('home', 'settings'));

  const drawings = r.root
    .findAll((n) => typeof n.type === 'string' && /^(broken|bold)\//.test(n.type))
    .map((n) => n.type);
  expect(drawings).toEqual([
    'bold/HomeIcon',
    'broken/UsersGroupRoundedIcon',
    'broken/BillListIcon',
    'broken/ConfettiIcon',
    'broken/SettingsIcon',
  ]);

  expect(tabNodes(r).map((n) => n.props.accessibilityState)).toEqual([
    { selected: true, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: true },
  ]);

  // Only the selected tab shows its name; a screen reader still gets all five.
  const t = i18n.getFixedT(i18n.language, 'common');
  const labels = tabNodes(r).map((n) => n.props.accessibilityLabel);
  expect(labels).toEqual(NAMES.map((name) => t(`nav.${name}`)));
  expect(shownNames(r)).toEqual([t('nav.home')]);
  labels.forEach((label, i) => {
    expect(String(label).trim()).not.toBe('');
    expect(label).not.toBe(`nav.${NAMES[i]}`); // a real translation, not the missing-key fallback
  });
  act(() => r.unmount());
});

// The name moves with the selection, sliding unless the phone's "remove animations" is on.
describe('choosing another tab', () => {
  afterEach(() => jest.restoreAllMocks());

  test('slides on the native thread only, so opening the screen does not stall it', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const timing = jest.spyOn(Animated, 'timing');
    const r = await render(bar('home'));
    expect(timing).not.toHaveBeenCalled();
    await act(async () => r.update(bar('transactions')));
    expect(timing).toHaveBeenCalled();
    for (const [, config] of timing.mock.calls) expect(config.useNativeDriver).toBe(true);
    act(() => r.unmount());
  });

  test('with "remove animations" the new name is just there', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const timing = jest.spyOn(Animated, 'timing');
    const r = await render(bar('home'));
    await act(async () => r.update(bar('transactions')));
    expect(timing).not.toHaveBeenCalled();
    expect(shownNames(r)).toEqual([i18n.t('nav.transactions', { ns: 'common' })]);
    act(() => r.unmount());
  });

  test('draws again only the icons of the tab left and the tab entered', async () => {
    const r = await render(bar('home'));
    const icon = jest.spyOn(IconModule, 'Icon');
    await act(async () => r.update(bar('transactions')));
    expect(icon.mock.calls.map(([props]) => props.name)).toEqual(['home', 'bill']);
    act(() => r.unmount());
  });
});

describe('where the bar puts things', () => {
  const labelWidths = [40, 50, 90, 70, 60];
  const width = 336;
  const { iconBox, gap } = BAR_TAB;
  const pillPadding = 16;

  test.each([0, 2, 4])('tab %d selected: the pill holds its icon and name', (selected) => {
    for (const rtl of [false, true]) {
      const { pill, tabs } = barLayout({ width, labelWidths, selected, rtl, pillPadding });
      expect(pill.width).toBe(2 * pillPadding + iconBox + gap + labelWidths[selected]!);
      // The targets fill the bar, and nothing leaves it.
      expect(tabs.reduce((sum, tab) => sum + tab.width, 0)).toBeCloseTo(width);
      const { iconX, labelMiddle } = tabs[selected]!;
      const half = labelWidths[selected]! / 2;
      expect(Math.min(iconX, labelMiddle - half)).toBeCloseTo(pill.x + pillPadding);
      expect(Math.max(iconX + iconBox, labelMiddle + half)).toBeCloseTo(
        pill.x + pill.width - pillPadding,
      );
      // The icons left alone stay outside the pill.
      tabs.forEach((tab, i) => {
        if (i === selected) return;
        expect(tab.iconX + iconBox <= pill.x || tab.iconX >= pill.x + pill.width).toBe(true);
      });
    }
  });

  test('Arabic is the mirror image of English', () => {
    const ltr = barLayout({ width, labelWidths, selected: 1, rtl: false, pillPadding });
    const rtl = barLayout({ width, labelWidths, selected: 1, rtl: true, pillPadding });
    ltr.tabs.forEach((tab, i) => {
      expect(rtl.tabs[i]!.iconX).toBeCloseTo(width - tab.iconX - iconBox);
    });
    expect(rtl.pill.x).toBeCloseTo(width - ltr.pill.x - ltr.pill.width);
  });
});

describe('between the tabs’ screens', () => {
  const at = (progress: number, rtl: boolean) => {
    const { sceneStyleInterpolator } = screenTransition(false, rtl);
    const { sceneStyle } = sceneStyleInterpolator!({
      current: { progress: new Animated.Value(progress) },
    });
    return {
      opacity: Number(JSON.stringify(sceneStyle.opacity)),
      x: Number(JSON.stringify(sceneStyle.transform[0]!.translateX)),
    };
  };

  test('a short fade and slide from the side its tab is on, mirrored in Arabic', () => {
    expect(screenTransition(false, false).transitionSpec!.config.duration).toBeLessThanOrEqual(300);
    expect(at(0, false)).toEqual({ opacity: 1, x: 0 });
    expect(at(1, false)).toEqual({ opacity: 0, x: 24 });
    expect(at(-1, false)).toEqual({ opacity: 0, x: -24 });
    expect(at(1, true)).toEqual({ opacity: 0, x: -24 });
  });

  test('with "remove animations" there is none', () => {
    expect(screenTransition(true, false).animation).toBe('none');
  });
});

describe('the glass', () => {
  // Option B (Zaki, Dec 29): a slight blur, about 2.4 dp soft whatever the screen's density.
  test('asks Android for a slight blur', async () => {
    const r = await render(bar('home'));
    const { intensity, blurReductionFactor } = r.root.findByType(BlurView).props;
    // The library hands Android intensity / factor, which it then multiplies by 4.
    const sigma = 0.57735 * (((intensity as number) / (blurReductionFactor as number)) * 4) + 0.5;
    expect(sigma / PixelRatio.get()).toBeGreaterThan(2.2);
    expect(sigma / PixelRatio.get()).toBeLessThan(2.7);
    act(() => r.unmount());
  });

  // expo-blur only sends the radius to Android when it changes after the target is connected.
  test('sends the blur strength again a frame after the bar appears', () => {
    const frames: FrameRequestCallback[] = [];
    jest
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((frame) => frames.push(frame));
    let r!: ReactTestRenderer;
    act(() => {
      r = create(bar('home'));
    });
    const intensity = () => r.root.findByType(BlurView).props.intensity as number;
    expect(intensity()).not.toBe(10);
    act(() => frames.forEach((frame) => frame(0)));
    expect(intensity()).toBe(10);
    act(() => r.unmount());
    jest.restoreAllMocks();
  });

  const tint = async () => {
    const r = await render(bar('home'));
    const node = r.root.find((n) => typeof n.type === 'string' && n.props.testID === 'bar-tint');
    const { backgroundColor } = StyleSheet.flatten(node.props.style);
    act(() => r.unmount());
    return backgroundColor as string;
  };
  afterEach(() => jest.restoreAllMocks());

  test.each([
    [31, '0.15)'],
    [30, '0.97)'],
  ])('Android API %d: see-through only where it can blur', async (version, alpha) => {
    jest.replaceProperty(Platform, 'OS', 'android');
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue(version);
    expect(await tint()).toContain(alpha);
  });
});

// Phone tests: English at the largest text cut "Transactions" (Dec 24). With one name shown, it must
// fit beside the other four icons on a narrow phone and with a larger system font.
describe('the name at larger sizes', () => {
  /** Widths as a share of the font size: Tajawal Medium shaped with HarfBuzz, English in a wide font. */
  const EM: Record<string, number> = {
    الرئيسية: 3.53,
    الأشخاص: 4.2,
    المعاملات: 4.34,
    المناسبات: 4.4,
    الإعدادات: 3.84,
    Home: 2.6,
    People: 3.2,
    Transactions: 6,
    Occasions: 4.9,
    Settings: 4.1,
  };
  const sizes = async (language: string, width: number, fontScale: number) => {
    mockWindow = { width, fontScale };
    await act(async () => void (await i18n.changeLanguage(language)));
    const r = await render(bar('transactions'));
    const texts = r.root.findAllByType(Text).map((text) => {
      expect(text.props).toMatchObject({ allowFontScaling: false, numberOfLines: 1 });
      return {
        fontSize: StyleSheet.flatten(text.props.style).fontSize as number,
        em: EM[text.props.children as string]!,
      };
    });
    act(() => r.unmount());
    return texts;
  };
  afterAll(async () => {
    mockWindow = { width: 360, fontScale: 1 };
    await act(async () => void (await i18n.changeLanguage('ar')));
  });

  test.each(['ar', 'en'])('%s at the normal size: 13', async (language) => {
    for (const { fontSize } of await sizes(language, 360, 1)) expect(fontSize).toBe(13);
  });

  test.each([
    ['ar', 360, 1.3],
    ['ar', 360, 2],
    ['ar', 309, 1.3],
    ['en', 360, 1.3],
    ['en', 360, 2],
    ['en', 309, 1],
    ['en', 309, 1.3],
  ])('%s, %d wide at %d: the widest name fits beside four icons', async (...args) => {
    const texts = await sizes(...args);
    const { fontSize } = texts[0]!;
    expect(new Set(texts.map((t) => t.fontSize)).size).toBe(1);
    // The bar's side insets and padding, four icon tabs, then the pill: its padding, icon, gap
    // and name. All a little tighter below 360.
    const narrow = args[1] < 360;
    const around = 2 * (narrow ? 12 : 16) + 2 * 8 + 4 * (narrow ? 36 : 40);
    const widest = Math.max(...texts.map((t) => t.em)) * fontSize;
    const pill = 2 * (narrow ? 12 : 16) + BAR_TAB.iconBox + BAR_TAB.gap + widest;
    expect(around + pill).toBeLessThanOrEqual(args[1]);
    expect(fontSize).toBeGreaterThanOrEqual(11);
  });
});
