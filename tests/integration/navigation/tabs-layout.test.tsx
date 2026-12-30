// The tabs' layout: what a switch of tabs relies on to be smooth (Zaki, Dec 29).
import { ExpoRoot } from 'expo-router';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { useEffect } from 'react';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import TabsLayout from '@/app/(app)/(tabs)/_layout';
import { markHomeShown } from '@/features/startup/afterHome';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const built: string[] = [];
/** The tabs built by the time the splash went, once per call. */
const builtAtSplashHide: string[][] = [];
jest.mock('expo-splash-screen', () => ({
  hide: jest.fn(() => void builtAtSplashHide.push([...built].sort())),
  preventAutoHideAsync: jest.fn(),
}));
const page = (name: string) =>
  function Page() {
    useEffect(() => void built.push(name), []);
    return <Text>{name}</Text>;
  };

// The bar's order: a screen slides in from the side its tab is on.
const NAMES = ['index', 'persons', 'transactions', 'occasions', 'settings'];

let r: ReactTestRenderer;
beforeAll(async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  const context = inMemoryContext({
    _layout: TabsLayout,
    ...Object.fromEntries(NAMES.map((name) => [name, page(name)])),
  });
  await act(async () => void (r = create(<ExpoRoot context={context} location="/" />)));
});
afterAll(() => act(() => r.unmount()));

const tabNamed = (name: string) =>
  r.root.find(
    (n) =>
      typeof n.type !== 'string' &&
      n.props.accessibilityLabel === i18n.t(`nav.${name}`, { ns: 'common' }) &&
      n.props.onPress,
  );

// Zaki, Dec 30: smoothness first. No tab is built on a tap, and the splash covers the building.
test('every tab is built with the launch, and the splash goes once Home shows its data', async () => {
  expect([...built].sort()).toEqual([...NAMES].sort());
  expect(builtAtSplashHide).toEqual([]);
  // Two steps: the effect that waits for a free moment runs as the first act ends.
  await act(async () => markHomeShown());
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));
  expect(builtAtSplashHide).toEqual([[...NAMES].sort()]);
  await act(async () => void tabNamed('settings').props.onPress());
  await act(async () => void tabNamed('home').props.onPress());
  expect(tabNamed('home').props.accessibilityState).toMatchObject({ selected: true });
  expect(built).toHaveLength(NAMES.length);
});

// Zaki, Dec 29: a flicker. The layout drew the navigator again on a change of tab, which started
// its transition over with the screen being left no longer part of it, so it vanished at once.
test('choosing a tab starts each screen’s transition once', async () => {
  const label = i18n.t('nav.persons', { ns: 'common' });
  const timing = jest.spyOn(Animated, 'timing');
  const tab = r.root.find(
    (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && n.props.onPress,
  );
  await act(async () => void tab.props.onPress());
  const screens = (duration: number) =>
    timing.mock.calls.filter(([, config]) => config.duration === duration).map(([value]) => value);
  // The screen left and the screen chosen, and neither cut short by a jump.
  expect(screens(250)).toHaveLength(2);
  expect(screens(0).filter((value) => screens(250).includes(value))).toEqual([]);
  timing.mockRestore();
});
