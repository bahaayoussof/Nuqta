// The findings of spec 021: the whole text at any font size, what a screen reader hears, the phone's
// "remove animations" setting, and Back.
import type { ComponentProps } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  type ViewInstance,
} from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { CoachMark } from '@/features/onboarding/CoachMark';
import i18n from '@/i18n';

const mockWindow = { width: 320, height: 600, scale: 2, fontScale: 2 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mockWindow,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

/** Something lit from y 200 to 400: with the 16 kept at the edges, 166 is free on either side. */
const lit = {
  current: {
    measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) =>
      cb(0, 200, 320, 200),
  } as unknown as ViewInstance,
};
const steps = [
  { target: lit, title: 'one', body: 'first words' },
  { target: lit, title: 'two', body: 'second words' },
  { target: lit, title: 'three', body: 'third words' },
];

let tree: ReactTestRenderer;
let onFinish: jest.Mock;
let announced: jest.SpyInstance;

/** The card: the one view told to be modal for a screen reader. */
const card = () =>
  tree.root.find(
    (n: ReactTestInstance) => typeof n.type === 'string' && n.props.accessibilityViewIsModal,
  );
const cardStyle = () => StyleSheet.flatten(card().props.style);
/** The phone lays the card out at this height, and the step shows. */
const layout = (height: number) =>
  act(() => card().props.onLayout({ nativeEvent: { layout: { height } } }));
const wait = (ms = 1000) => act(() => jest.advanceTimersByTime(ms));
const press = (label: string) =>
  act(() =>
    tree.root
      .findAllByType(Button)
      .find((b) => b.props.label === label)!
      .props.onPress(),
  );
const textOf = (words: string): ComponentProps<typeof Text> =>
  tree.root.findAllByType(Text).find((n) => n.props.children === words)!.props;

async function open() {
  await act(async () => {
    tree = create(<CoachMark steps={steps} onFinish={onFinish} />);
  });
  wait();
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  onFinish = jest.fn();
  announced = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockReturnValue(undefined);
});
afterEach(async () => {
  act(() => tree.unmount());
  jest.useRealTimers();
  jest.restoreAllMocks();
  await i18n.changeLanguage('ar');
});

describe('a step that fits on neither side of the lit part', () => {
  test('keeps its whole text, and stays on the screen', async () => {
    await open();
    layout(300);
    expect(textOf('one').numberOfLines).toBeUndefined();
    expect(textOf('first words').numberOfLines).toBeUndefined();
    expect(tree.root.findAllByType(ScrollView)).toHaveLength(0);
    expect(cardStyle()).toMatchObject({ top: 600 - 16 - 300, opacity: 1 });
  });

  test('scrolls its text when it is taller than the screen, with the buttons outside it', async () => {
    await open();
    layout(900);
    const scroller = tree.root.findByType(ScrollView);
    expect(scroller.findAllByType(Text).map((n) => n.props.children)).toEqual([
      'one',
      'first words',
    ]);
    expect(scroller.props.showsVerticalScrollIndicator).toBe(true);
    expect(tree.root.findAllByType(Button)).toHaveLength(2);
    expect(cardStyle()).toMatchObject({ top: 16, maxHeight: 600 - 32, opacity: 1 });
    // The height it has once it scrolls is not taken for its own.
    layout(600 - 32);
    expect(tree.root.findAllByType(ScrollView)).toHaveLength(1);
  });
});

describe('a screen reader', () => {
  test.each([
    ['ar', 'التالي', 'الخطوة 1 من 3', 'الخطوة 2 من 3'],
    ['en', 'Next', 'Step 1 of 3', 'Step 2 of 3'],
  ])('hears each step and its number once (%s)', async (language, next, first, second) => {
    await i18n.changeLanguage(language);
    await open();
    expect(announced).not.toHaveBeenCalled();
    layout(150);
    wait();
    expect(announced.mock.calls).toEqual([[`${first}. one. first words`]]);
    expect(textOf('one').accessibilityLabel).toBe(`${first}. one`);
    press(next);
    wait();
    layout(140);
    wait();
    expect(announced.mock.calls.slice(1)).toEqual([[`${second}. two. second words`]]);
    expect(textOf('two').accessibilityLabel).toBe(`${second}. two`);
  });
});

describe('the "remove animations" setting', () => {
  /** How far the card starts from its place on the second step, and how long the dots move. */
  const moves = async (reduce: boolean) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
    await open();
    layout(150);
    wait();
    const timing = jest.spyOn(Animated, 'timing');
    press('التالي');
    wait(60);
    layout(140);
    const calls = timing.mock.calls.map(([, config]) => config);
    return {
      slides: calls.filter((c) => c.useNativeDriver).length,
      dots: calls.filter((c) => !c.useNativeDriver).map((c) => c.duration),
    };
  };

  test('on: nothing slides', async () => {
    expect(await moves(true)).toEqual({ slides: 0, dots: [0, 0, 0] });
  });

  test('off: the card slides and the dots move', async () => {
    expect(await moves(false)).toEqual({ slides: 1, dots: [220, 220, 220] });
  });
});

describe('Back', () => {
  test.each([0, 1, 2])('closes the tour like "Skip" (%i steps in)', async (taps) => {
    await open();
    for (let i = 0; i < taps; i++) press('التالي');
    expect(onFinish).not.toHaveBeenCalled();
    act(() => tree.root.findByType(Modal).props.onRequestClose());
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});
