// The current step's dot on Home (Zaki, Dec 30): it fades in as slowly as it fades out, every time.
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { BREATH_MS, GetStarted } from '@/features/home/GetStarted';

jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(effect, [effect]),
}));

let tree: ReactTestRenderer | null = null;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  // The native driver moves nothing JavaScript can read. The loop round the two fades runs in
  // JavaScript either way, and that is where the dot was put back to the wrong value.
  const timing = Animated.timing;
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation((value, config) => timing(value, { ...config, useNativeDriver: false }));
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const pass = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
/** How visible the first step's dot is now, read off its animated value. */
const opacity = () => {
  const [dot] = tree!.root.findAll(
    (n) => n.props.testID === 'get-started-dot' && typeof n.type !== 'string',
  );
  const style = StyleSheet.flatten(dot!.props.style) as { opacity: { __getValue(): number } };
  return style.opacity.__getValue();
};

test('a slow fade in and a slow fade out, the second time round too', async () => {
  await act(async () => {
    tree = create(<GetStarted hasPerson={false} onAddPerson={jest.fn()} onRecord={jest.fn()} />);
  });
  const seen: number[] = [];
  let at = 0;
  for (const moment of [0.25, 0.5, 0.75, 1.25, 1.5]) {
    await pass(moment * BREATH_MS - at);
    at = moment * BREATH_MS;
    seen.push(opacity());
  }
  const [rising, full, falling, again, fullAgain] = seen as [
    number,
    number,
    number,
    number,
    number,
  ];
  for (const half of [rising, falling, again]) {
    expect(half).toBeGreaterThan(0.25);
    expect(half).toBeLessThan(0.75);
  }
  expect(full).toBeGreaterThan(0.95);
  expect(fullAgain).toBeGreaterThan(0.95);
});
