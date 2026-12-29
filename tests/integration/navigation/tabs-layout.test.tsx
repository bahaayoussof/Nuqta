// The tabs' layout: what a switch of tabs relies on to be smooth (Zaki, Dec 29).
import { BlurTargetView } from 'expo-blur';
import { ExpoRoot } from 'expo-router';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { useEffect } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import TabsLayout from '@/app/(app)/(tabs)/_layout';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const built: string[] = [];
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

test('every tab is built once, after the first, and switching builds nothing', async () => {
  expect(built).toEqual(NAMES);
  const label = i18n.t('nav.settings', { ns: 'common' });
  const tab = () =>
    r.root.find(
      (n) => typeof n.type !== 'string' && n.props.accessibilityLabel === label && n.props.onPress,
    );
  await act(async () => void tab().props.onPress());
  expect(tab().props.accessibilityState).toMatchObject({ selected: true });
  expect(built).toEqual(NAMES);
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
  expect(screens(310)).toHaveLength(2);
  expect(screens(0).filter((value) => screens(310).includes(value))).toEqual([]);
  timing.mockRestore();
});

// The blur is drawn over the window's background from the target's children alone.
test('the blurred screens carry their own opaque background', () => {
  const child = r.root.findByType(BlurTargetView).props.children;
  expect(StyleSheet.flatten(child.props.style).backgroundColor).toBeTruthy();
});
