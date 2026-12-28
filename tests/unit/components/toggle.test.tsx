// Zaki, Dec 28: the switch jumped and flickered. The knob now slides to the row's end (left in
// Arabic) and the on colour fades in, both on the native driver. Jest has no native driver to
// run the frames, so the timing is checked as asked for and its end applied by hand.
import { Animated } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Toggle, TOGGLE_TRAVEL } from '@/components/Toggle';
import i18n from '@/i18n';

type Config = Animated.TimingAnimationConfig;
const timings: { value: Animated.Value; config: Config }[] = [];
let tree: ReactTestRenderer | null = null;

beforeEach(() => {
  timings.length = 0;
  jest.spyOn(Animated, 'timing').mockImplementation((value, config) => {
    timings.push({ value: value as Animated.Value, config });
    return {
      start: () => (value as Animated.Value).setValue(config.toValue as number),
      stop: () => undefined,
      reset: () => undefined,
    };
  });
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
});

type Node = { __getValue: () => number };
const styleWith = (key: string) =>
  tree!.root
    .findAllByType(Animated.View)
    .map((n) => [n.props.style].flat(3).find((s) => s && key in s))
    .find(Boolean);
const knobX = () => (styleWith('transform').transform[0].translateX as Node).__getValue();
const fillOpacity = () => (styleWith('opacity').opacity as Node).__getValue();

const show = (value: boolean) =>
  act(() => {
    const ui = <Toggle value={value} onChange={jest.fn()} accessibilityLabel="الإشعارات" />;
    if (tree) tree.update(ui);
    else tree = create(ui);
  });

test.each([
  ['ar', -TOGGLE_TRAVEL],
  ['en', TOGGLE_TRAVEL],
])('in %s the knob slides to the row end and the colour fades in, then back', async (lang, end) => {
  await act(async () => {
    await i18n.changeLanguage(lang);
  });
  show(false);
  expect(knobX()).toBe(0);
  expect(fillOpacity()).toBe(0);

  show(true);
  const on = timings.at(-1)!;
  expect(on.config).toMatchObject({ toValue: 1, useNativeDriver: true });
  expect(on.config.duration).toBeGreaterThan(100);
  expect(knobX()).toBeCloseTo(end);
  expect(fillOpacity()).toBeCloseTo(1);

  show(false);
  expect(timings.at(-1)!.config).toMatchObject({ toValue: 0, useNativeDriver: true });
  expect(knobX()).toBeCloseTo(0);
  expect(fillOpacity()).toBeCloseTo(0);
});
