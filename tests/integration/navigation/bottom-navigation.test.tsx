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

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 360, height: 800, scale: 3, fontScale: mockFontScale }),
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

// Phone test, Dec 24: English at the largest text cut "Transactions" and "Occasions".
describe('tab widths', () => {
  const shares = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(
        <BottomNavigation
          tabs={NAMES.map((name) => ({ name, selected: name === 'home', onPress: jest.fn() }))}
        />,
      );
    });
    const tabs = r.root.findAll(
      (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'tab',
    );
    const out = tabs.map((n) => {
      const style = StyleSheet.flatten(n.props.style);
      return style.flexGrow ?? style.flex;
    });
    for (const label of r.root.findAllByType(Text)) {
      expect(label.props.adjustsFontSizeToFit).toBe(true);
    }
    act(() => r.unmount());
    return out;
  };

  beforeAll(async () => {
    await i18n.changeLanguage('en');
  });
  afterAll(async () => {
    mockFontScale = 1;
    await i18n.changeLanguage('ar');
  });

  test('are equal at the normal text size', () => {
    mockFontScale = 1;
    expect(shares()).toEqual([1, 1, 1, 1, 1]);
  });

  test('follow the label length at a larger text size', () => {
    mockFontScale = 1.3;
    expect(shares()).toEqual([6, 6, 12, 9, 8]);
  });
});
