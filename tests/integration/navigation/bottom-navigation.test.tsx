// Spec 009 FR-009: the active tab draws Bold, every other tab (coming-soon Settings included)
// draws Broken; labels, selected and disabled states are unchanged. Solar is stubbed by
// tests/mocks/solar{Broken,Bold}.js, so each drawing renders as a host element named after it.
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import { Stop } from 'react-native-svg';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
import * as IconModule from '@/components/Icon';
import { BAR_TAB, barLayout, inkShift } from '@/components/bottomBarLayout';
import { screenTransition } from '@/components/screenTransition';
import i18n from '@/i18n';

let mockBottomInset = 0;
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: mockBottomInset, left: 0, right: 0 }),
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

  test.each([
    ['persons', 0.53],
    ['settings', 1],
  ] as const)('the pill gets small on the way to %s, and opens again', async (to, shrink) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const r = await render(bar('home'));
    const timing = jest.spyOn(Animated, 'timing');
    await act(async () => r.update(bar(to)));
    const configs = timing.mock.calls.map(([, config]) => config);
    // Half the slide down, half back up, inside the 350 of the slide itself.
    expect(configs.filter((c) => c.duration === 175).map((c) => c.toValue)).toEqual([shrink, 0]);
    expect(configs.some((c) => c.duration === 350)).toBe(true);
    act(() => r.unmount());
  });

  // Zaki, Dec 31: a name coming in while its icon was still moving was drawn over it.
  test('the new name waits for its icon to arrive', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const r = await render(bar('home'));
    const timing = jest.spyOn(Animated, 'timing');
    await act(async () => r.update(bar('transactions')));
    const fadeIn = timing.mock.calls.map(([, c]) => c).filter((c) => c.duration === 120);
    expect(fadeIn.map((c) => [c.toValue, c.delay])).toEqual([[1, 350]]);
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
  const { iconBox, pillPadding, gap } = BAR_TAB;

  test.each([0, 2, 4])('tab %d selected: the pill holds its icon and name', (selected) => {
    for (const rtl of [false, true]) {
      const { pill, tabs } = barLayout({ width, labelWidths, selected, rtl });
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

  // Zaki, Dec 31: the selected icon and name stood off the middle of the highlight.
  test.each([
    // The empty room beside each Bold drawing, on its left (English) and right (Arabic).
    ['home', 0, 2, 2],
    ['users', 1, 2, 3],
    ['bill', 2, 3, 3],
    ['confetti', 3, 3, 1.25],
    ['settings', 4, 3, 2],
  ] as const)('%s selected: what is drawn is in the middle of the pill', (icon, i, left, right) => {
    for (const rtl of [false, true]) {
      const shift = inkShift(icon, rtl);
      const { pill, tabs } = barLayout({ width, labelWidths, selected: i, rtl, shift });
      const { iconX, labelMiddle } = tabs[i]!;
      const half = labelWidths[i]! / 2;
      // The 24 drawing sits 1 inside its box; an Arabic name ends 1 short of its own width.
      const fromLeft = rtl ? labelMiddle - half + 1 - pill.x : iconX + 1 + left - pill.x;
      const fromRight =
        pill.x + pill.width - (rtl ? iconX + iconBox - 1 - right : labelMiddle + half);
      expect(fromLeft).toBeCloseTo(fromRight);
      // The pill stays where it was.
      expect(pill).toEqual(barLayout({ width, labelWidths, selected: i, rtl }).pill);
    }
  });

  test('Arabic is the mirror image of English', () => {
    const ltr = barLayout({ width, labelWidths, selected: 1, rtl: false });
    const rtl = barLayout({ width, labelWidths, selected: 1, rtl: true });
    ltr.tabs.forEach((tab, i) => {
      expect(rtl.tabs[i]!.iconX).toBeCloseTo(width - tab.iconX - iconBox);
    });
    expect(rtl.pill.x).toBeCloseTo(width - ltr.pill.x - ltr.pill.width);
  });
});

describe('between the tabs’ screens', () => {
  const at = (progress: number, rtl: boolean, reduceMotion = false) => {
    const { sceneStyleInterpolator } = screenTransition(reduceMotion, rtl, 360);
    const { sceneStyle } = sceneStyleInterpolator!({
      current: { progress: new Animated.Value(progress) },
    });
    return {
      opacity: sceneStyle.opacity,
      x: Number(JSON.stringify(sceneStyle.transform[0]!.translateX)),
    };
  };

  // Zaki, Dec 31: a cross-fade drew the two over each other, which read as a flicker.
  test('the screens push each other, solid, from the side its tab is on, mirrored in Arabic', () => {
    expect(screenTransition(false, false, 360).transitionSpec!.config.duration).toBe(250);
    expect(at(0, false)).toEqual({ opacity: undefined, x: 0 });
    expect(at(1, false)).toEqual({ opacity: undefined, x: 360 });
    expect(at(-1, false)).toEqual({ opacity: undefined, x: -360 });
    expect(at(1, true).x).toBe(-360);
    // Half way the two meet edge to edge: a whole screen's width between them.
    expect(at(0.5, false).x - at(-0.5, false).x).toBe(360);
  });

  test('with "remove animations" it takes no time and the styles stay', () => {
    expect(screenTransition(true, false, 360).transitionSpec!.config.duration).toBe(0);
    expect(at(0, false, true).x).toBe(0);
    expect(at(1, false, true).x).toBe(360);
  });
});

describe('the glass', () => {
  // Zaki, Dec 30: smoothness first, so no blur to draw again on every frame.
  test('the bar fades in to a nearly solid colour', async () => {
    const r = await render(bar('home'));
    const opacities = r.root.findAllByType(Stop).map((stop) => stop.props.stopOpacity as number);
    // From clear to the full tint, with no step in between that would show as a line.
    expect(opacities[0]).toBe(0);
    expect(opacities.at(-1)).toBe(0.97);
    act(() => r.unmount());
  });
});

describe('the room under the tabs', () => {
  afterAll(() => {
    mockBottomInset = 0;
  });

  const padding = async (inset: number) => {
    mockBottomInset = inset;
    const r = await render(bar('home'));
    const list = r.root.find(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tablist',
    );
    const { paddingBottom } = StyleSheet.flatten(list.props.style);
    act(() => r.unmount());
    return paddingBottom as number;
  };

  // The 46 high pill sits 2 inside its 50 high row.
  test('gesture navigation: the pill stands 20 above the screen’s edge', async () => {
    for (const inset of [0, 16, 24]) expect((await padding(inset)) + 2).toBe(20);
  });

  // A low row of buttons too, not only the usual 48.
  test('system buttons: the bar clears them', async () => {
    for (const inset of [28, 32, 44, 48])
      expect(await padding(inset)).toBeGreaterThanOrEqual(inset);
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

  test.each(['ar', 'en'])('%s at the normal size: 15', async (language) => {
    for (const { fontSize } of await sizes(language, 360, 1)) expect(fontSize).toBe(15);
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
    // Bar padding, four 40 wide icon tabs, then the pill: its padding, icon, gap and name.
    const widest = Math.max(...texts.map((t) => t.em)) * fontSize;
    expect(2 * 12 + 4 * 40 + 2 * 12 + BAR_TAB.iconBox + BAR_TAB.gap + widest).toBeLessThanOrEqual(
      args[1],
    );
    expect(fontSize).toBeGreaterThanOrEqual(11);
  });
});

// Zaki, Dec 31: the Arabic name sat a little above the icon's middle.
describe('the name beside its icon', () => {
  afterAll(async () => void (await act(async () => void (await i18n.changeLanguage('ar')))));

  // At 15: Tajawal comes down 2.88, the centred system font not at all.
  test.each([
    ['ar', 2.88],
    ['en', 0],
  ])('%s: lowered by %d', async (language, lowered) => {
    await act(async () => void (await i18n.changeLanguage(language)));
    const r = await render(bar('transactions'));
    for (const text of r.root.findAllByType(Text)) {
      const { transform } = StyleSheet.flatten(text.props.style);
      const translateY = (transform as { translateY: number }[] | undefined)?.[0]?.translateY;
      expect(translateY ?? 0).toBeCloseTo(lowered);
    }
    act(() => r.unmount());
  });
});

// The fade above the bar was about half the bar's height (Zaki, Dec 31).
describe('the fade under the bar', () => {
  test('starts at the bar’s top edge and is full before the pill', async () => {
    const r = await render(bar('home'));
    const list = r.root.find(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tablist',
    );
    const { height, paddingTop } = StyleSheet.flatten(list.props.style) as {
      height: number;
      paddingTop: number;
    };
    const stops = r.root.findAllByType(Stop);
    const first = stops[0]!.props;
    const last = stops[stops.length - 1]!.props;
    const tint = r.root.find((n) => n.props.testID === 'bar-tint' && n.props.height !== undefined);
    expect(tint.props.height).toBe(height);
    expect(first.stopOpacity).toBe(0);
    expect(first.offset).toBe(0);
    expect(last.offset * height).toBeCloseTo(paddingTop);
    act(() => r.unmount());
  });
});
