// Zaki, Dec 25: the date was cut short by the "المعاملات: 2" badge. The row shows the number alone,
// only when there are transactions, and the whole date.
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, Text } from 'react-native';

import { Badge } from '@/components/Badge';
import { OccasionRow } from '@/features/occasions/OccasionRow';

function render(props: { count: number; date?: string | null }) {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(
      <OccasionRow
        title="فرح أحمد"
        type="زفاف / فرح"
        date="15 ديسمبر 2026"
        countLabel={`المعاملات: ${props.count}`}
        icon="calendar"
        onPress={jest.fn()}
        {...props}
      />,
    );
  });
  return r;
}
const texts = (r: ReactTestRenderer) => r.root.findAllByType(Text).map((n) => n.props.children);

test('the count is the number alone, before the arrow; a screen reader hears it in words', () => {
  const r = render({ count: 12 });
  expect(r.root.findByType(Badge).props.label).toBe('12');
  const row = r.root.find(
    (n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button',
  );
  expect(row.props.accessibilityLabel).toBe('فرح أحمد, زفاف / فرح, 15 ديسمبر 2026, المعاملات: 12');
  act(() => r.unmount());
});

test('an occasion without transactions shows no number', () => {
  const r = render({ count: 0 });
  expect(r.root.findAllByType(Badge)).toHaveLength(0);
  act(() => r.unmount());
});

test('the date is a part of its own that can drop under the type, without its dot', () => {
  const r = render({ count: 2 });
  expect(texts(r)).toEqual(['فرح أحمد', '•', 'زفاف / فرح', '•', '15 ديسمبر 2026', '2']);
  const parts = r.root.findAll(
    (n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.flexWrap === 'wrap',
  );
  expect(parts).toHaveLength(1);
  // The first dot of each line falls outside the clipped caption.
  const start = StyleSheet.flatten(parts[0].props.style).marginStart as number;
  const dot = r.root.findAllByType(Text)[1];
  expect(start).toBe(-(StyleSheet.flatten(dot.props.style).width as number));
  const clip = r.root.findAll(
    (n) => typeof n.type === 'string' && StyleSheet.flatten(n.props.style)?.overflow === 'hidden',
  );
  expect(clip.map((n) => n.findAllByType(Text).length)).toEqual([4]);
  act(() => r.unmount());
});

test('no date: the type alone', () => {
  const r = render({ count: 0, date: null });
  expect(texts(r)).toEqual(['فرح أحمد', '•', 'زفاف / فرح']);
  act(() => r.unmount());
});
