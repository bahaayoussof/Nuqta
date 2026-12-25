import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { colorsLight, componentSize } from '@/theme/tokens';
import '@/i18n';

/** 012 T006 — `destructive-text`: plain red text, no border or fill, same height as the others. */

const render = async (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(el);
  });
  return tree;
};

/** The host view of the button (jest-expo renders Pressable as a host View). */
const buttonNode = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.type === 'string' && n.props.accessibilityRole === 'button')[0];

const pressableStyle = (tree: ReactTestRenderer) =>
  StyleSheet.flatten(buttonNode(tree).props.style);

describe('Button destructive-text (012)', () => {
  it('renders red text with no border and no fill, at the shared button height', async () => {
    const tree = await render(<Button label="حذف الحساب نهائياً" variant="destructive-text" />);
    const style = pressableStyle(tree);
    expect(style.backgroundColor).toBe('transparent');
    expect(style.borderWidth).toBe(0);
    expect(style.minHeight).toBe(componentSize.buttonHeight);
    const label = tree.root.findByType(Text);
    expect(label.props.children).toBe('حذف الحساب نهائياً');
    expect(StyleSheet.flatten(label.props.style).color).toBe(colorsLight.destructive);
  });

  it('renders the label alone, and a spinner in its place while loading, at the same height', async () => {
    const tree = await render(<Button label="احفظ" />);
    expect(
      buttonNode(tree)
        .findAllByType(Text)
        .map((n) => n.props.children),
    ).toEqual(['احفظ']);
    // Full-width label stretches so Android cannot wrap its last word (D6-007, bug-012).
    expect(StyleSheet.flatten(tree.root.findByType(Text).props.style).alignSelf).toBe('stretch');
    expect(pressableStyle(tree).minHeight).toBe(componentSize.buttonHeight);

    const loading = await render(<Button label="احفظ" loading />);
    expect(loading.root.findAllByType(Text)).toHaveLength(0);
    expect(loading.root.findAllByType(ActivityIndicator)).toHaveLength(1);
    expect(pressableStyle(loading).minHeight).toBe(componentSize.buttonHeight);
  });

  it('calls onPress, and not when disabled', async () => {
    const onPress = jest.fn();
    const tree = await render(<Button label="x" variant="destructive-text" onPress={onPress} />);
    const pressable = tree.root.find(
      (n) => typeof n.props.onPress === 'function' && n.props.accessibilityRole === 'button',
    );
    pressable.props.onPress();
    expect(onPress).toHaveBeenCalled();

    const disabled = await render(
      <Button label="x" variant="destructive-text" onPress={onPress} disabled />,
    );
    expect(buttonNode(disabled).props.accessibilityState).toEqual(
      expect.objectContaining({ disabled: true }),
    );
  });

  it('small is 26 high, its label 12, and still 44 to touch', async () => {
    const tree = await render(<Button label="حاول تاني" size="small" fullWidth={false} />);
    const { hitSlop } = buttonNode(tree).props;
    const { minHeight } = pressableStyle(tree);
    expect(minHeight).toBe(26);
    expect(Number(minHeight) + hitSlop.top + hitSlop.bottom).toBe(44);
    expect(StyleSheet.flatten(tree.root.findByType(Text).props.style).fontSize).toBe(12);
  });
});
