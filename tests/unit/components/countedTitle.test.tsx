// Zaki, Dec 24: how many transactions, in a small grey pill beside the title, not in brackets.
import { StyleSheet, Text, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { CountedTitle } from '@/components/CountedTitle';
import { colorsLight } from '@/theme/palette';

let tree: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});
const show = (count: number) => {
  act(() => {
    tree = create(<CountedTitle title="سجل المعاملات" count={count} />);
  });
  const root = tree!.root;
  return {
    texts: root.findAllByType(Text).map((n) => String(n.props.children)),
    spoken: root.findAllByType(View)[0].props.accessibilityLabel as string,
    pills: root
      .findAllByType(View)
      .map((n) => StyleSheet.flatten(n.props.style))
      .filter((st) => st.borderRadius === 9999),
  };
};

test.each([
  [1, '1'],
  [6, '6'],
  [213, '213'],
  [1250, '1,250'],
])('%s: the number alone in the pill, spoken with the title', (count, number) => {
  const { texts, spoken, pills } = show(count);
  expect(texts).toEqual(['سجل المعاملات', number]);
  expect(spoken).toBe(`سجل المعاملات, ${number}`);
  expect(pills).toHaveLength(1);
  // Grey, and it grows with the text: no fixed height or width.
  expect(pills[0]).toMatchObject({ backgroundColor: colorsLight.surface });
  expect(pills[0].height ?? pills[0].width).toBeUndefined();
});

test('nothing beside the title when there are none', () => {
  expect(show(0)).toEqual({ texts: ['سجل المعاملات'], spoken: 'سجل المعاملات', pills: [] });
});
