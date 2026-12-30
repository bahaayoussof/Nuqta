import type { ReactElement } from 'react';
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { NuqtaLoader } from '@/components/ui/NuqtaLoader';
import { fade } from '@/theme/fade';
import { appMark, colorsLight, componentSize } from '@/theme/tokens';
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

  it('renders the label alone, and the loader over it while loading, at the same size', async () => {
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
    // The words stay laid out, unseen, so the button keeps its width and height.
    expect(StyleSheet.flatten(loading.root.findByType(Text).props.style).opacity).toBe(0);
    expect(loading.root.findAllByType(NuqtaLoader)).toHaveLength(1);
    expect(pressableStyle(loading).minHeight).toBe(componentSize.buttonHeight);
    expect(buttonNode(loading).props.accessibilityState).toEqual({ disabled: true, busy: true });
    expect(buttonNode(loading).props.accessibilityLabel).toBe('احفظ');
  });

  it('dims the fill while loading, not the button as a whole, so the loader keeps its colour', async () => {
    const loading = await render(<Button label="x" loading />);
    expect(pressableStyle(loading).opacity).toBe(1);
    expect(pressableStyle(loading).backgroundColor).toBe(fade(colorsLight.primary));
    // A button that is only disabled looks as it did.
    const off = await render(<Button label="x" disabled />);
    expect(pressableStyle(off).opacity).toBe(0.45);
    expect(pressableStyle(off).backgroundColor).toBe(colorsLight.primary);
  });

  it('keeps the dot green, except on a destructive button where it takes the words’ colour', async () => {
    const loader = async (variant: 'primary' | 'destructive' | 'destructive-text') =>
      (await render(<Button label="x" variant={variant} loading />)).root.findByType(NuqtaLoader)
        .props;
    expect((await loader('primary')).dotColor).toBe(appMark.dotTo);
    const filled = await loader('destructive');
    expect(filled.dotColor).toBe(filled.color);
    expect((await loader('destructive-text')).dotColor).toBe(colorsLight.destructive);
  });

  it('draws the loader at 30 on a full-height button and 24 on a small one', async () => {
    const size = async (button: ReactElement) =>
      (await render(button)).root.findByType(NuqtaLoader).props.size;
    expect(await size(<Button label="x" loading />)).toBe(30);
    expect(await size(<Button label="x" size="small" loading />)).toBeUndefined();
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
});

describe('Button with an icon (export sheet "شارك", Dec 25)', () => {
  it('puts the icon at the label start, in the label colour, centred with it; the name is the label', async () => {
    const tree = await render(<Button label="شارك" icon="share" />);
    const icon = tree.root.findByType(Icon);
    expect(icon.props).toEqual(expect.objectContaining({ name: 'share', size: 20 }));
    const label = tree.root.findByType(Text);
    expect(icon.props.color).toBe(StyleSheet.flatten(label.props.style).color);
    // Icon first in the row, so it sits at the start: right in Arabic, left in English.
    const row = icon.parent!.parent!;
    expect(StyleSheet.flatten(row.props.style)).toEqual(
      expect.objectContaining({
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
      }),
    );
    expect(buttonNode(tree).props.accessibilityLabel).toBe('شارك');
  });

  it('hides the icon and the words while loading', async () => {
    const tree = await render(<Button label="شارك" icon="share" loading />);
    const row = tree.root.findByType(Icon).parent!.parent!;
    expect(StyleSheet.flatten(row.props.style).opacity).toBe(0);
    expect(tree.root.findAllByType(NuqtaLoader)).toHaveLength(1);
  });
});
