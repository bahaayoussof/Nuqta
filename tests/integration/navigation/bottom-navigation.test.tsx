// Spec 009 FR-009: the active tab draws Bold, every other tab (coming-soon Settings included)
// draws Broken; labels, selected and disabled states are unchanged. Solar is stubbed by
// tests/mocks/solar{Broken,Bold}.js, so each drawing renders as a host element named after it.
import { StyleSheet, Text } from 'react-native';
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

  const t = i18n.getFixedT(i18n.language, 'common');
  const labels = r.root.findAllByType(Text).map((n) => n.props.children);
  expect(labels).toEqual(NAMES.map((name) => t(`nav.${name}`)));
  labels.forEach((label, i) => {
    expect(String(label).trim()).not.toBe('');
    expect(label).not.toBe(`nav.${NAMES[i]}`); // a real translation, not the missing-key fallback
  });
  act(() => r.unmount());
});

// Phone tests: English at the largest text cut "Transactions" (Dec 24), and at 1.3 the Arabic labels
// touched each other, more so with a large display size (Dec 25).
describe('the labels at larger sizes', () => {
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
  const labels = async (language: string, width: number, fontScale: number) => {
    mockWindow = { width, fontScale };
    await act(async () => void (await i18n.changeLanguage(language)));
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <BottomNavigation
          tabs={NAMES.map((name) => ({ name, selected: name === 'home', onPress: jest.fn() }))}
        />,
      );
    });
    const tabs = r.root
      .findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab')
      .map((n) => {
        const text = n.findByType(Text);
        // Its size already holds the phone's; a font wider than expected shrinks, never loses letters.
        expect(text.props).toMatchObject({ allowFontScaling: false, adjustsFontSizeToFit: true });
        return {
          tab: StyleSheet.flatten(n.props.style),
          fontSize: StyleSheet.flatten(text.props.style).fontSize as number,
          em: EM[text.props.children as string],
        };
      });
    act(() => r.unmount());
    return tabs;
  };
  afterAll(async () => {
    mockWindow = { width: 360, fontScale: 1 };
    await act(async () => void (await i18n.changeLanguage('ar')));
  });

  test.each(['ar', 'en'])(
    '%s: as before at the normal size: equal shares, 12',
    async (language) => {
      for (const { tab, fontSize } of await labels(language, 360, 1)) {
        expect(tab.flex).toBe(1);
        expect(tab.paddingHorizontal).toBeUndefined();
        expect(fontSize).toBe(12);
      }
    },
  );

  test.each([
    ['ar', 360, 1.3],
    ['ar', 360, 2],
    ['ar', 309, 1.3],
    ['ar', 309, 1],
    ['en', 360, 1.3],
    ['en', 309, 1.3],
  ])('%s, %d wide at %d: all at one size, a gap between every two', async (...args) => {
    const tabs = await labels(...args);
    expect(new Set(tabs.map((t) => t.fontSize)).size).toBe(1);
    for (const { tab } of tabs) {
      expect(tab).toMatchObject({ flexGrow: 1, flexBasis: 'auto', paddingHorizontal: 4 });
    }
    // Each label with its padding on both sides fits the bar together with the others.
    const together = tabs.reduce((sum, t) => sum + t.em * t.fontSize + 8, 0);
    expect(together).toBeLessThanOrEqual(args[1] - 8);
    expect(tabs[0].fontSize).toBeGreaterThan(11);
  });

  test('at 1.3 the labels still grow by a quarter in Arabic', async () => {
    expect((await labels('ar', 360, 1.3))[0].fontSize).toBeGreaterThan(15);
  });
});
