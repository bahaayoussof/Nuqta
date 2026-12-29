// Spec 009 FR-009: the active tab draws Bold, every other tab (coming-soon Settings included)
// draws Broken; labels, selected and disabled states are unchanged. Solar is stubbed by
// tests/mocks/solar{Broken,Bold}.js, so each drawing renders as a host element named after it.
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomNavigation, type BottomTabName } from '@/components/BottomNavigation';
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

test('active tab is Bold, the rest Broken; labels and states unchanged', () => {
  const tabs = NAMES.map((name) => ({
    name,
    selected: name === 'home',
    onPress: jest.fn(),
    comingSoon: name === 'settings',
  }));
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<BottomNavigation tabs={tabs} />);
  });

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

  const tabNodes = r.root.findAll(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab',
  );
  expect(tabNodes.map((n) => n.props.accessibilityState)).toEqual([
    { selected: true, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: false },
    { selected: false, disabled: true },
  ]);

  // Only the selected tab shows its name; a screen reader still gets all five.
  const t = i18n.getFixedT(i18n.language, 'common');
  const labels = tabNodes.map((n) => n.props.accessibilityLabel);
  expect(labels).toEqual(NAMES.map((name) => t(`nav.${name}`)));
  expect(shownNames(r)).toEqual([t('nav.home')]);
  labels.forEach((label, i) => {
    expect(String(label).trim()).not.toBe('');
    expect(label).not.toBe(`nav.${NAMES[i]}`); // a real translation, not the missing-key fallback
  });
  act(() => r.unmount());
});

/** The names a person sees: the others sit in a closed (zero wide, clear) clip. */
function shownNames(r: ReactTestRenderer): string[] {
  return r.root
    .findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab')
    .flatMap((tab) => {
      const text = tab.findByType(Text);
      let node = text.parent;
      while (node) {
        const style = StyleSheet.flatten(node.props.style);
        if (style?.overflow === 'hidden') break;
        node = node.parent;
      }
      const { opacity, width } = StyleSheet.flatten(node!.props.style);
      return Number(JSON.stringify(opacity)) > 0 && Number(JSON.stringify(width)) > 0
        ? [text.props.children as string]
        : [];
    });
}

const bar = (selected: BottomTabName) => (
  <BottomNavigation
    tabs={NAMES.map((name) => ({ name, selected: name === selected, onPress: jest.fn() }))}
  />
);

// The name moves with the selection, sliding unless the phone's "remove animations" is on.
describe('choosing another tab', () => {
  afterEach(() => jest.restoreAllMocks());

  test.each([
    ['off', false, 2],
    ['on', true, 0],
  ])('with "remove animations" %s', async (_, reduce, slides) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
    const timing = jest.spyOn(Animated, 'timing');
    let r!: ReactTestRenderer;
    await act(async () => void (r = create(bar('home'))));
    timing.mockClear();
    await act(async () => r.update(bar('transactions')));
    // Only the tab left and the tab entered move.
    expect(timing.mock.calls.filter(([, config]) => config.duration === 200)).toHaveLength(slides);
    // With no slide, the new name is there at once.
    if (reduce) expect(shownNames(r)).toEqual([i18n.t('nav.transactions', { ns: 'common' })]);
    act(() => r.unmount());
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
    let r!: ReactTestRenderer;
    act(() => {
      r = create(bar('transactions'));
    });
    const texts = r.root.findAllByType(Text).map((text) => {
      expect(text.props).toMatchObject({ allowFontScaling: false, numberOfLines: 1 });
      return {
        fontSize: StyleSheet.flatten(text.props.style).fontSize as number,
        em: EM[text.props.children as string],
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
    const { fontSize } = texts[0];
    expect(new Set(texts.map((t) => t.fontSize)).size).toBe(1);
    // Bar padding, four 40 wide icon tabs, then the pill: its padding, icon, gap and name.
    const widest = Math.max(...texts.map((t) => t.em)) * fontSize;
    expect(2 * 12 + 4 * 40 + 2 * 12 + 24 + 6 + widest).toBeLessThanOrEqual(args[1]);
    expect(fontSize).toBeGreaterThanOrEqual(11);
  });
});
