// Spec 009 FR-009: the active tab draws Bold, every other tab (coming-soon Settings included)
// draws Broken; selected and disabled states are unchanged. Floating pill (2026-12-23): only the
// active tab shows its label, in the capsule; every tab keeps its name as its accessibility label. Solar is stubbed by
// tests/mocks/solar{Broken,Bold}.js, so each drawing renders as a host element named after it.
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BottomNavigation, type BottomTabName } from '@/design-system/BottomNavigation';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const NAMES: BottomTabName[] = ['home', 'persons', 'transactions', 'occasions', 'settings'];

test('active tab is Bold with its label, the rest Broken with none; states unchanged', () => {
  const tabs = NAMES.map((name) => ({
    name,
    selected: name === 'home',
    onPress: jest.fn(),
    comingSoon: name === 'settings',
  }));
  jest.useFakeTimers();
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<BottomNavigation tabs={tabs} />);
  });
  act(() => {
    jest.advanceTimersByTime(500);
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
  const labels = r.root.findAll((n) => n.type === Text).map((n) => n.props.children);
  expect(labels).toEqual([t('nav.home')]);

  const names = tabNodes.map((n) => n.props.accessibilityLabel);
  expect(names).toEqual(NAMES.map((name) => t(`nav.${name}`)));
  names.forEach((name, i) => {
    expect(String(name).trim()).not.toBe('');
    expect(name).not.toBe(`nav.${NAMES[i]}`); // a real translation, not the missing-key fallback
  });
  act(() => r.unmount());
  jest.useRealTimers();
});

test('switching tabs moves the label to the new active tab once the animation ends', () => {
  jest.useFakeTimers();
  const tabsFor = (active: BottomTabName) =>
    NAMES.map((name) => ({ name, selected: name === active, onPress: jest.fn() }));
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<BottomNavigation tabs={tabsFor('home')} />);
  });
  act(() => {
    jest.advanceTimersByTime(500);
  });
  act(() => {
    r.update(<BottomNavigation tabs={tabsFor('persons')} />);
  });
  act(() => {
    jest.advanceTimersByTime(500);
  });

  const t = i18n.getFixedT(i18n.language, 'common');
  const labels = r.root.findAll((n) => n.type === Text).map((n) => n.props.children);
  expect(labels).toEqual([t('nav.persons')]);
  act(() => r.unmount());
  jest.useRealTimers();
});
