// Audit Dec 24, #35: the person and occasion pickers drew every row at once.
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { OptionList } from '@/components/OptionList';

const options = Array.from({ length: 400 }, (_, i) => ({ value: `p${i}`, label: `شخص ${i}` }));
const rows = (tree: ReactTestRenderer) =>
  tree.root.findAll(
    (n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function',
    { deep: false },
  );

test('a virtualized list of 400 draws the first rows only, and a tap picks its row', async () => {
  const onSelect = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<OptionList virtualized options={options} selected="p1" onSelect={onSelect} />);
  });
  expect(rows(tree).length).toBeLessThan(40);
  await act(async () => rows(tree)[3].props.onPress());
  expect(onSelect).toHaveBeenCalledWith('p3');
  await act(async () => tree.unmount());
});

test('a short list draws all its rows', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <OptionList options={options.slice(0, 30)} selected={null} onSelect={jest.fn()} />,
    );
  });
  expect(rows(tree)).toHaveLength(30);
  await act(async () => tree.unmount());
});

test.each([
  [false, 44],
  [true, 48],
])('a list with filter=%s has rows %i high', async (filter, height) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <OptionList
        filter={filter}
        options={options.slice(0, 2)}
        selected={null}
        onSelect={jest.fn()}
      />,
    );
  });
  const style = rows(tree)[0]!.props.style;
  const flat = StyleSheet.flatten(typeof style === 'function' ? style({ pressed: false }) : style);
  expect(flat.minHeight).toBe(height);
  await act(async () => tree.unmount());
});
