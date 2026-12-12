// Receipt amount (owner, 2026-12-12): one line, 44 down to a 22 floor, never cut.
import { Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { fitAmountFontSize, ReceiptAmountInput } from '@/design-system/ReceiptCard';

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
