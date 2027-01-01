// Receipt amount (owner, 2026-12-12): one line, 44 down to a 22 floor, never cut.
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { fitAmountFontSize, ReceiptAmountInput, ReceiptCard } from '@/components/ReceiptCard';

const layout = (width: number) => ({ nativeEvent: { layout: { x: 0, y: 0, width, height: 54 } } });

test('font size: full size when it fits, shrinks in proportion, stops at 22', () => {
  expect(fitAmountFontSize(0, 0)).toBe(44); // before the first layout
  expect(fitAmountFontSize(100, 280)).toBe(44);
  expect(fitAmountFontSize(350, 280)).toBe(35);
  expect(fitAmountFontSize(2000, 280)).toBe(22);
});

test('input shrinks to the measured width of its text', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ReceiptAmountInput
        value="10,000,000.00"
        onChangeText={jest.fn()}
        color="#000000"
        placeholderColor="#999999"
        accessibilityLabel="Amount"
      />,
    );
  });
  const fontSize = () =>
    tree.root
      .findByType(TextInput)
      .props.style.reduce((size: number, s: { fontSize?: number }) => s.fontSize ?? size, 0);
  const measured = tree.root.findByType(Text);
  expect(measured.props.children).toBe('10,000,000.00');
  expect(fontSize()).toBe(44);
  act(() => {
    (tree.toJSON() as { props: { onLayout: (e: unknown) => void } }).props.onLayout(layout(288));
    measured.props.onLayout(layout(350));
  });
  expect(fontSize()).toBe(35);
  act(() => tree.unmount());
});

test('empty: no value, no native placeholder, a drawn 0 until focused; filled: no 0; never a controlled range', () => {
  const el = (value: string) => (
    <ReceiptAmountInput
      value={value}
      onChangeText={jest.fn()}
      color="#000000"
      placeholderColor="#999999"
      accessibilityLabel="Amount"
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el(''));
  });
  const input = () => tree.root.findByType(TextInput).props;
  // Missing from React Native's jest mock of TextInput.
  const setSelection = jest.fn();
  tree.root.findByType(TextInput).instance.setSelection = setSelection;
  const zeros = () =>
    tree.root
      .findAllByType(Text)
      .filter((n) => [n.props.style].flat().some((s) => s?.color === '#999999'));
  expect(input().value).toBe('');
  // The native prop puts Android's caret at the trailing edge.
  expect(input().placeholder).toBeUndefined();
  expect(zeros()).toHaveLength(1);
  act(() => input().onFocus());
  expect(zeros()).toHaveLength(0);
  act(() => input().onBlur());
  expect(zeros()).toHaveLength(1);
  act(() => tree.update(el('500')));
  expect(input().value).toBe('500');
  expect(zeros()).toHaveLength(0);
  expect(input().selection).toBeUndefined();
  act(() => input().onFocus());
  expect(setSelection).toHaveBeenLastCalledWith(3, 3); // caret at the end, nothing selected
  act(() => tree.unmount());
});

// Phone report, Dec 25: 300,250, Back, a tap on the right of the number, 3 → 3,300,250.
describe('coming back to the amount', () => {
  const listeners = new Set<() => void>();
  const hideKeyboard = () => act(() => listeners.forEach((l) => l()));
  beforeEach(() => {
    listeners.clear();
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, l: () => void) => {
      if (event === 'keyboardDidHide') listeners.add(l);
      return { remove: () => listeners.delete(l) };
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  test('the keyboard closed with Back leaves the field, so the next tap starts at the end', () => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <ReceiptAmountInput
          value="300,250"
          onChangeText={jest.fn()}
          color="#000000"
          placeholderColor="#999999"
          accessibilityLabel="Amount"
        />,
      );
    });
    const input = tree.root.findByType(TextInput);
    // Left to right in Arabic too: a right-to-left line starts at the number's right edge.
    expect(StyleSheet.flatten(input.props.style)).toMatchObject({
      direction: 'ltr',
      textAlign: 'center',
    });
    const setSelection = jest.fn();
    const blur = jest.fn(() => input.props.onBlur());
    Object.assign(input.instance, { setSelection, blur });

    hideKeyboard(); // another field's keyboard: not ours
    expect(blur).not.toHaveBeenCalled();
    act(() => input.props.onFocus());
    hideKeyboard();
    expect(blur).toHaveBeenCalledTimes(1);
    act(() => input.props.onFocus());
    expect(setSelection.mock.calls).toEqual([
      [7, 7],
      [7, 7],
    ]);
    act(() => tree.unmount());
    expect(listeners.size).toBe(0);
  });
});

// Phone report, Dec 25: a delete in the middle of 3,002,571 did nothing, then left 002,571.
test('an edit in the middle goes on in the middle; at the end the caret is left to Android', () => {
  let tree!: ReactTestRenderer;
  const onChangeText = jest.fn();
  const el = (value: string) => (
    <ReceiptAmountInput
      value={value}
      onChangeText={onChangeText}
      color="#000000"
      placeholderColor="#999999"
      accessibilityLabel="Amount"
    />
  );
  act(() => {
    tree = create(el('3,002,571'));
  });
  const input = tree.root.findByType(TextInput);
  const setSelection = jest.fn();
  Object.assign(input.instance, { setSelection });
  const caretAt = (n: number) =>
    act(() => input.props.onSelectionChange({ nativeEvent: { selection: { start: n, end: n } } }));

  caretAt(6);
  act(() => input.props.onChangeText('3,002571'));
  expect(onChangeText).toHaveBeenLastCalledWith('300,571');
  expect(setSelection.mock.calls).toEqual([[3, 3]]);

  act(() => tree.update(el('300,571')));
  caretAt(7);
  act(() => input.props.onChangeText('300,57'));
  expect(onChangeText).toHaveBeenLastCalledWith('30,057');
  expect(setSelection).toHaveBeenLastCalledWith(6, 6);

  act(() => tree.update(el('12')));
  caretAt(2);
  act(() => input.props.onChangeText('123'));
  expect(onChangeText).toHaveBeenLastCalledWith('123');
  expect(setSelection).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
});

test('currency sits at the logical end edge, vertically centered, opposite the start-aligned amount label', () => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(
      <ReceiptCard
        amountLabel="Amount"
        currencyLabel="EGP"
        amountSlot={
          <ReceiptAmountInput
            value="500"
            onChangeText={jest.fn()}
            color="#000000"
            placeholderColor="#999999"
            accessibilityLabel="Amount, EGP"
          />
        }
      >
        <View />
      </ReceiptCard>,
    );
  });

  const flatStyle = (style: unknown) =>
    Object.assign({}, ...([style].flat(Infinity).filter(Boolean) as Record<string, unknown>[]));

  const amountLabel = tree.root.findAllByType(Text).find((n) => n.props.children === 'Amount');
  expect(amountLabel).toBeDefined();
  expect(flatStyle(amountLabel!.props.style).alignSelf).toBe('flex-start');

  // Visible currency (not the hidden measurement copy inside amountMeasure).
  const currencyTexts = tree.root.findAllByType(Text).filter((n) => n.props.children === 'EGP');
  expect(currencyTexts.length).toBe(2);
  const visibleCurrency = currencyTexts[1];
  const currencyTextStyle = flatStyle(visibleCurrency.props.style);
  expect(currencyTextStyle.fontSize).toBe(14);

  const currencyBox = visibleCurrency.parent!;
  const boxStyle = flatStyle(currencyBox.props.style);
  expect(boxStyle).toMatchObject({
    position: 'absolute',
    top: 0,
    bottom: 0,
    end: 0,
    justifyContent: 'center',
  });
  expect(boxStyle.left).toBeUndefined();
  expect(boxStyle.right).toBeUndefined();

  act(() => tree.unmount());
});

test('toneScope="amountBlock" fades the state gradient to 0 above the perforation divider', () => {
  const { LinearGradient, Path, Stop } = jest.requireActual('react-native-svg');
  const renderCard = (toneScope?: 'card' | 'amountBlock') => {
    let tree!: ReactTestRenderer;
    act(() => {
      tree = create(
        <ReceiptCard
          amountLabel="Amount"
          currencyLabel="EGP"
          tone="paid"
          toneScope={toneScope}
          amountSlot={<View />}
        >
          <View />
        </ReceiptCard>,
      );
    });
    // Trigger card layout so the SVG paths render.
    const cardView = tree.root
      .findAllByType(View)
      .find((v) => typeof v.props.onLayout === 'function');
    act(() => {
      cardView!.props.onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 400 } },
      });
    });
    return tree;
  };

  const amountBlockTree = renderCard('amountBlock');
  const paidGrad = amountBlockTree.root
    .findAllByType(LinearGradient)
    .find((g) => g.props.id === 'receiptTintPaid')!;
  const paidStops = paidGrad.findAllByType(Stop);
  expect(paidStops[0].props.stopOpacity).toBeGreaterThan(0);
  expect(paidStops[1].props.stopOpacity).toBe(0);

  const tintPath = amountBlockTree.root
    .findAllByType(Path)
    .find((p) => p.props.fill === 'url(#receiptTintPaid)')!;
  // Default notchY is 140, NOTCH_RADIUS is 10 -> path ends at y = 130 (above notches & divider)
  expect(tintPath.props.d).toContain('L 320 130 L 0 130 Z');
  act(() => amountBlockTree.unmount());

  const cardTree = renderCard();
  const cardGrad = cardTree.root
    .findAllByType(LinearGradient)
    .find((g) => g.props.id === 'receiptTintPaid')!;
  const cardStops = cardGrad.findAllByType(Stop);
  expect(cardStops[1].props.stopOpacity).toBeCloseTo(cardStops[0].props.stopOpacity / 5);
  act(() => cardTree.unmount());
});

test('a new transaction: the field takes the focus once, when told to', () => {
  const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
  const el = (focusNow: boolean, value = '') => (
    <ReceiptAmountInput
      value={value}
      onChangeText={jest.fn()}
      color="#000000"
      placeholderColor="#999999"
      accessibilityLabel="Amount"
      focusNow={focusNow}
    />
  );
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el(false));
  });
  expect(focus).not.toHaveBeenCalled();
  act(() => tree.update(el(true)));
  act(() => tree.update(el(true, '5')));
  expect(focus).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
  focus.mockRestore();
});
