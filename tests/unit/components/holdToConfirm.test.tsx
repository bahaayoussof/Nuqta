// 2026-12-17: Delete account's confirm. It runs only after a full hold (two seconds by default);
// letting go early runs nothing; a screen reader's activate confirms, since it cannot hold.
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { HOLD_MS, HoldToConfirmButton } from '@/components/HoldToConfirmButton';
import i18n from '@/i18n';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const render = async (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(el);
  });
  return tree;
};

const button = (tree: ReactTestRenderer) =>
  tree.root.find((n) => n.props?.testID === 'hold-to-confirm' && n.props.onPressIn);

const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

test('the default hold is two seconds', () => {
  expect(HOLD_MS).toBe(2000);
});

test('holding to the end confirms once', async () => {
  const onConfirm = jest.fn();
  const tree = await render(<HoldToConfirmButton label="احذف حسابي" onConfirm={onConfirm} />);
  await act(async () => button(tree).props.onPressIn());
  await advance(HOLD_MS - 500);
  expect(onConfirm).not.toHaveBeenCalled();
  await advance(1000);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('letting go early confirms nothing', async () => {
  const onConfirm = jest.fn();
  const tree = await render(<HoldToConfirmButton label="احذف حسابي" onConfirm={onConfirm} />);
  await act(async () => button(tree).props.onPressIn());
  await advance(HOLD_MS - 1000);
  await act(async () => button(tree).props.onPressOut());
  await advance(HOLD_MS * 2);
  expect(onConfirm).not.toHaveBeenCalled();
});

test('a screen reader activate confirms; not while loading or disabled', async () => {
  const activate = { nativeEvent: { actionName: 'activate' } };
  const onConfirm = jest.fn();
  let tree = await render(<HoldToConfirmButton label="x" onConfirm={onConfirm} />);
  expect(button(tree).props.accessibilityActions).toEqual([{ name: 'activate' }]);
  await act(async () => button(tree).props.onAccessibilityAction(activate));
  expect(onConfirm).toHaveBeenCalledTimes(1);

  tree = await render(<HoldToConfirmButton label="x" onConfirm={onConfirm} loading />);
  await act(async () => button(tree).props.onAccessibilityAction(activate));
  tree = await render(<HoldToConfirmButton label="x" onConfirm={onConfirm} disabled />);
  await act(async () => button(tree).props.onAccessibilityAction(activate));
  await act(async () => button(tree).props.onPressIn());
  await advance(HOLD_MS * 2);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

test('while loading its fill is dimmed, the loader is not, and it cannot be pressed', async () => {
  const tree = await render(<HoldToConfirmButton label="x" onConfirm={jest.fn()} loading />);
  const host = tree.root.find(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button',
  );
  // Not the button as a whole: that would dim the loader with it.
  expect(StyleSheet.flatten(host.props.style).opacity).toBe(1);
  expect(StyleSheet.flatten(host.props.style).borderColor).toMatch(/, 0\.45\)$/);
  const fill = tree.root
    .findAll((n) => typeof n.type === 'string')
    .filter((n) => StyleSheet.flatten(n.props.style)?.opacity === 0.45);
  expect(fill).toHaveLength(1);
  expect(host.props.accessibilityState).toEqual({ disabled: true, busy: true });
});

test.each(['ar', 'en'])(
  'in %s the fill and its label are anchored at the reading start, never left or right',
  async (language) => {
    await act(async () => void (await i18n.changeLanguage(language)));
    const tree = await render(<HoldToConfirmButton label="x" onConfirm={jest.fn()} />);
    const anchored = tree.root
      .findAll((n) => typeof n.type === 'string')
      .map((n) => StyleSheet.flatten(n.props.style))
      .filter((s) => s?.position === 'absolute' && 'start' in s);
    // The fill and the white label inside it.
    expect(anchored).toHaveLength(2);
    for (const style of anchored) {
      expect(style.start).toBe(0);
      expect(style).not.toHaveProperty('left');
      expect(style).not.toHaveProperty('right');
    }
    await act(async () => void (await i18n.changeLanguage('ar')));
  },
);

test('the fill carries a white copy of the label over the red one', async () => {
  const tree = await render(<HoldToConfirmButton label="احذف حسابي" onConfirm={jest.fn()} />);
  const colorOf = (n: { props: { style?: unknown } }) => {
    let color: string | undefined;
    for (const s of [n.props.style].flat(Infinity)) {
      if (s && typeof s === 'object' && 'color' in s) color = (s as { color: string }).color;
    }
    return color;
  };
  const colors = (root: typeof tree.root) =>
    new Set(root.findAll((n) => n.props?.children === 'احذف حسابي').map(colorOf));
  const fill = tree.root.find((n) => n.props?.testID === 'hold-to-confirm-fill');
  expect(colors(fill)).toEqual(new Set(['#FFFFFF']));
  // The red label underneath, plus the white copy in the fill.
  expect(colors(tree.root).size).toBe(2);
});
