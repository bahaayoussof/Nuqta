// Receipt direction tab (owner, 2026-12-18): the paid / received choice sits inside the amount
// card, on the perforation; the currency sits beside the number, muted, at its baseline.
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import {
  ReceiptAmount,
  ReceiptCard,
  ReceiptDirectionTab,
  ReceiptRow,
} from '@/components/ReceiptCard';

const render = (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(el);
  });
  return tree;
};

const tab = (value: 'RECEIVED' | 'PAID', onChange = jest.fn()) => (
  <ReceiptDirectionTab value={value} onChange={onChange} receivedLabel="استلمت" paidLabel="دفعت" />
);

const radios = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => n.props?.accessibilityRole === 'radio', { deep: false });

const flat = (style: unknown) => StyleSheet.flatten(style as never) ?? {};

test('paid comes first, the selected one is tinted with no border', () => {
  const onChange = jest.fn();
  const tree = render(tab('PAID', onChange));
  const [paid, received] = radios(tree);
  expect(paid.findByType(Text).props.children).toBe('دفعت');
  expect(received.findByType(Text).props.children).toBe('استلمت');
  expect(paid.props.accessibilityState).toEqual({ checked: true });
  expect(received.props.accessibilityState).toEqual({ checked: false });

  const selected = flat(paid.props.style);
  expect(selected.backgroundColor).toMatch(/^rgba\(.+, 0\.12\)$/);
  expect(selected.borderColor).toBeUndefined();
  expect(selected.borderWidth).toBeUndefined();
  const unselected = flat(received.props.style);
  expect(unselected.backgroundColor).toBeUndefined();
  expect(unselected.borderColor).toBeUndefined();
  expect(unselected.borderWidth).toBeUndefined();

  // Selected label takes the state colour, the other one the muted colour.
  const paidLabel = flat(paid.findByType(Text).props.style);
  const receivedLabel = flat(received.findByType(Text).props.style);
  expect(paidLabel.fontSize).toBe(13);
  expect(paidLabel.fontWeight).toBe('700');
  expect(receivedLabel.color).not.toBe(paidLabel.color);

  act(() => received.props.onPress());
  expect(onChange).toHaveBeenCalledWith('RECEIVED');
  act(() => tree.unmount());
});

test('the card puts the tab at the bottom of the amount block and the currency beside the number', () => {
  const tree = render(
    <ReceiptCard
      amountLabel="المبلغ"
      currencyLabel="ج.م"
      tone="paid"
      amountSlot={<ReceiptAmount value="500" color="#F26D6D" />}
      directionTab={tab('PAID')}
    >
      <ReceiptRow label="الشخص" value="أحمد" isLast />
    </ReceiptCard>,
  );
  const currencies = tree.root
    .findAllByType(Text)
    .filter((n) => n.props.children === 'ج.م' && !n.props.onLayout);
  expect(currencies).toHaveLength(1);
  const currency = flat(currencies[0].props.style);
  expect(currency.fontSize).toBe(14);
  expect(currency.color).not.toBe('#F26D6D');
  // Drawn beside the number, inside the amount, not on a line of its own under it.
  const box = flat(currencies[0].parent?.props.style);
  expect(box.position).toBe('absolute');
  expect(typeof box.bottom).toBe('number');

  expect(radios(tree)).toHaveLength(2);
  act(() => tree.unmount());
});

test('container clips overflow and insets segments by the dashed border width with concentric inner radii', () => {
  const tree = render(tab('RECEIVED'));
  const container = tree.root.find((n) => n.props?.accessibilityRole === 'radiogroup');
  const containerStyle = flat(container.props.style);
  expect(containerStyle.overflow).toBe('hidden');
  expect(containerStyle.padding).toBe(1);
  expect(containerStyle.borderTopStartRadius).toBe(12);
  expect(containerStyle.borderTopEndRadius).toBe(12);

  const [paid, received] = radios(tree);
  const firstStyle = flat(paid.props.style);
  const lastStyle = flat(received.props.style);
  expect(firstStyle.borderTopStartRadius).toBe(11); // 12 outer minus the 1px border
  expect(firstStyle.borderTopEndRadius).toBeUndefined();
  expect(lastStyle.borderTopEndRadius).toBe(11);
  expect(lastStyle.borderTopStartRadius).toBeUndefined();

  act(() => tree.unmount());
});
