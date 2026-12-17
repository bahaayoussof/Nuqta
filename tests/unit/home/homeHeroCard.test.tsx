import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HomeHeroCard } from '@/design-system/HomeHeroCard';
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
  net: bigint;
  onPressOwedToMe?: jest.Mock;
  onPressIOwe?: jest.Mock;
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

test('net > 0 shows green badge and triggers onPressOwedToMe on badge & ليك panel', () => {
  const onPressOwedToMe = jest.fn();
  const onPressIOwe = jest.fn();
  const r = renderHero({
    owedToMe: 340000n,
    iOwe: 120000n,
    net: 220000n,
    onPressOwedToMe,
    onPressIOwe,
  });

  const all = texts(r);
  expect(all).toContain('ليك نقطة بره');
  expect(all).not.toContain('عليك نقطة بره');
  expect(all).toContain('2,200');
  expect(all).toContain('3,400');
  expect(all).toContain('1,200');
  expect(all.filter((t) => t === 'EGP')).toHaveLength(1);

  const buttons = findButtons(r);
  expect(buttons).toHaveLength(3);
  act(() => buttons[0].props.onPress());
  act(() => buttons[1].props.onPress());
  expect(onPressOwedToMe).toHaveBeenCalledTimes(2);
  act(() => buttons[2].props.onPress());
  expect(onPressIOwe).toHaveBeenCalledTimes(1);
});

test('net < 0 shows عليك نقطة بره badge and triggers onPressIOwe', () => {
  const onPressOwedToMe = jest.fn();
  const onPressIOwe = jest.fn();
  const r = renderHero({
    owedToMe: 120000n,
    iOwe: 200000n,
    net: -80000n,
    onPressOwedToMe,
    onPressIOwe,
  });

  const all = texts(r);
  expect(all).toContain('عليك نقطة بره');
  expect(all).not.toContain('ليك نقطة بره');
  expect(all).toContain('800');

  const buttons = findButtons(r);
  act(() => buttons[0].props.onPress());
  expect(onPressIOwe).toHaveBeenCalledTimes(1);
});

test('both zero hides badge and panels, keeping only صافي حسابك, 0, and EGP', () => {
  const r = renderHero({ owedToMe: 0n, iOwe: 0n, net: 0n });
  const all = texts(r);
  expect(all).not.toContain('ليك نقطة بره');
  expect(all).not.toContain('عليك نقطة بره');
  expect(all).not.toContain('ليك');
  expect(all).not.toContain('عليك');
  expect(all).not.toContain('مفيش حاجة');
  expect(all.filter((t) => t === '0')).toHaveLength(1);
  expect(all.filter((t) => t === 'EGP')).toHaveLength(1);
});
