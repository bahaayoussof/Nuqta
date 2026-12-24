import { Image, StyleSheet, Text } from 'react-native';
import { Text as SvgText } from 'react-native-svg';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HomeHeroCard } from '@/features/home/HomeHeroCard';
import { KhalisLettering } from '@/features/home/KhalisLettering';
import { Icon } from '@/components/Icon';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | null = null;

beforeAll(async () => {
  await i18n.changeLanguage('ar');
});

afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

function renderHero(props: {
  owedToMe: bigint;
  iOwe: bigint;
  onPressOwedToMe?: jest.Mock;
  onPressIOwe?: jest.Mock;
  onPressProfile?: jest.Mock;
}) {
  act(() => {
    tree = create(<HomeHeroCard greeting="أهلاً بيك، بهاء" {...props} />);
  });
  return tree!;
}

const texts = (r: ReactTestRenderer) =>
  r.root.findAllByType(Text).map((n) => String(n.props.children));

const findButtons = (r: ReactTestRenderer) =>
  r.root.findAll(
    (n) =>
      typeof n.type !== 'string' &&
      n.props?.accessibilityRole === 'button' &&
      typeof n.props?.onPress === 'function',
  );

test('shows the summary subtitle, ليك and عليك with their amounts, and no net balance', () => {
  const r = renderHero({ owedToMe: 340000n, iOwe: 120000n });
  const all = texts(r);
  expect(all).toContain('ملخص حسابك');
  expect(all).toContain('ليك فلوس');
  expect(all).toContain('عليك فلوس');
  expect(all).toContain('3,400');
  expect(all).toContain('1,200');
  expect(all).not.toContain('2,200');
  expect(all).not.toContain('خالص');
});

test('the profile, ليك and عليك buttons call their handlers', () => {
  const onPressOwedToMe = jest.fn();
  const onPressIOwe = jest.fn();
  const onPressProfile = jest.fn();
  const r = renderHero({
    owedToMe: 340000n,
    iOwe: 120000n,
    onPressOwedToMe,
    onPressIOwe,
    onPressProfile,
  });

  const byLabel = (label: string) =>
    findButtons(r).find((b) => String(b.props.accessibilityLabel).startsWith(label))!;
  act(() => byLabel('الحساب').props.onPress());
  act(() => byLabel('ليك فلوس').props.onPress());
  act(() => byLabel('عليك فلوس').props.onPress());
  expect(onPressProfile).toHaveBeenCalledTimes(1);
  expect(onPressOwedToMe).toHaveBeenCalledTimes(1);
  expect(onPressIOwe).toHaveBeenCalledTimes(1);
});

test('one side at zero still shows both sides', () => {
  const all = texts(renderHero({ owedToMe: 50000n, iOwe: 0n }));
  expect(all).toContain('ليك فلوس');
  expect(all).toContain('عليك فلوس');
  expect(all).toContain('500');
  expect(all).toContain('0');
});

// Owner, Dec 19: settled is the faint خالص calligraphy with one line under it, no amounts.
test('both zero shows the settled line and the خالص lettering, with no ليك / عليك or summary label', () => {
  const r = renderHero({ owedToMe: 0n, iOwe: 0n });
  const all = texts(r);
  expect(all).toContain('مفيش فلوس بينك وبين حد');
  expect(all).not.toContain('ملخص حسابك');
  expect(all).not.toContain('ليك فلوس');
  expect(all).not.toContain('عليك فلوس');
  expect(all).not.toContain('0');
  const lettering = r.root.findAllByType(KhalisLettering);
  expect(lettering).toHaveLength(1);
  expect(lettering[0].props.accessibilityLabel).toBe('خالص');
});

// English has no Thuluth: the word itself is the faint lettering, and there is no drawing. It is
// SVG text centred in the full width, so Android can't cut off its italic "d" (Dec 19).
test('English settled sets the word in serif italic and the line under it, with no summary label', async () => {
  await i18n.changeLanguage('en');
  const r = renderHero({ owedToMe: 0n, iOwe: 0n });
  const word = r.root.findAllByType(SvgText);
  expect(word).toHaveLength(1);
  expect(word[0].props.children).toBe('Settled');
  expect(word[0].props).toMatchObject({
    textAnchor: 'middle',
    x: '50%',
    fontFamily: 'serif',
    fontStyle: 'italic',
  });
  const all = texts(r);
  expect(all).toContain('Nothing owed between you and anyone');
  expect(all).not.toContain('Your summary');
  expect(r.root.findAllByType(KhalisLettering)).toHaveLength(0);
  await i18n.changeLanguage('ar');
});

// Owner, Dec 18: greeting and avatar share one row; the greeting takes the rest (flex 1, Android
// measures Tajawal short) on one line.
test('the greeting is one line beside the avatar', () => {
  const r = renderHero({ owedToMe: 340000n, iOwe: 120000n });
  const greeting = r.root
    .findAllByType(Text)
    .find((n) => String(n.props.children) === 'أهلاً بيك، بهاء')!;
  expect(greeting.props.numberOfLines).toBe(1);
  expect(StyleSheet.flatten(greeting.props.style).flex).toBe(1);
  expect(StyleSheet.flatten(greeting.parent!.props.style).flexDirection).toBe('row');
});

// Phone test, Dec 24: the circle was blank white until the photo arrived.
test('avatar: the photo over the icon, and the icon alone when it fails or is missing', () => {
  act(() => {
    tree = create(
      <HomeHeroCard greeting="أهلاً" photo="https://lh3.example/p.jpg" owedToMe={1n} iOwe={0n} />,
    );
  });
  const image = tree!.root.findByType(Image);
  expect(image.props.source).toEqual({ uri: 'https://lh3.example/p.jpg' });
  expect(image.props.resizeMode).toBe('cover');
  expect(StyleSheet.flatten(image.props.style).position).toBe('absolute');
  expect(tree!.root.findAllByType(Icon).filter((i) => i.props.name === 'user')).toHaveLength(1);
  act(() => image.props.onError());
  expect(tree!.root.findAllByType(Image)).toHaveLength(0);
  expect(tree!.root.findAllByType(Icon).filter((i) => i.props.name === 'user')).toHaveLength(1);
});

test('the amber alert sits on the avatar only when sync needs attention', () => {
  const r = renderHero({ owedToMe: 1n, iOwe: 0n });
  expect(r.root.findAllByProps({ testID: 'home-avatar-alert' })).toHaveLength(0);
  act(() => {
    tree = create(<HomeHeroCard greeting="أهلاً" alert owedToMe={1n} iOwe={0n} />);
  });
  expect(tree!.root.findAllByProps({ testID: 'home-avatar-alert' }).length).toBeGreaterThan(0);
});

// Owner, Dec 22: the italic word is centred by its drawn ink, measured on the phone, not by a
// fixed shift. Until the measure comes in it keeps the shift he set by eye (10dp at 76dp).
test('English settled moves the word so its measured ink sits in the middle', async () => {
  jest.useFakeTimers();
  await i18n.changeLanguage('en');
  const r = renderHero({ owedToMe: 0n, iOwe: 0n });
  const svgOf = () => r.root.findByType(SvgText).parent!.parent!;
  const shiftOf = () => {
    const svg = r.root.findAll(
      (n) => n.props.accessibilityLabel === 'Settled' && n.props.onLayout,
    )[0];
    return StyleSheet.flatten(svg.props.style).transform?.[0]?.translateX;
  };
  expect(svgOf()).toBeTruthy();
  expect(shiftOf()).toBeCloseTo(-10);

  // The drawn word: ink from 120 to 290 in a 390-wide hero, so its middle is at 205, 10 right.
  const word = r.root.findByType(SvgText).instance as { getBBox: () => unknown };
  word.getBBox = () => ({ x: 120, y: 10, width: 170, height: 60 });
  const svg = r.root.findAll(
    (n) => n.props.accessibilityLabel === 'Settled' && n.props.onLayout,
  )[0];
  act(() => {
    svg.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 84 } } });
  });
  act(() => {
    jest.runOnlyPendingTimers();
  });
  expect(shiftOf()).toBeCloseTo(-10);

  word.getBBox = () => ({ x: 130, y: 10, width: 170, height: 60 });
  act(() => {
    svg.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 84 } } });
  });
  act(() => {
    jest.runOnlyPendingTimers();
  });
  // 400 / 2 - (130 + 85) = -15
  expect(shiftOf()).toBeCloseTo(-15);

  // A reading that makes no sense keeps the last good shift.
  word.getBBox = () => ({ x: 0, y: 0, width: 0, height: 0 });
  act(() => {
    svg.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 380, height: 84 } } });
  });
  act(() => {
    jest.runAllTimers();
  });
  expect(shiftOf()).toBeCloseTo(-15);

  await i18n.changeLanguage('ar');
  jest.useRealTimers();
});
