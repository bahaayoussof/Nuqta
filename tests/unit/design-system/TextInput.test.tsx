import { TextInput as RNTextInput, StyleSheet, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { TextInput } from '@/design-system/TextInput';
import i18n from '@/i18n';
import ar from '@/i18n/locales/ar/common.json';
import en from '@/i18n/locales/en/common.json';

/** 012 — password visibility toggle on every `secureTextEntry` field. */

const render = async (el: React.ReactElement) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(el);
  });
  return tree;
};

const toggles = (tree: ReactTestRenderer, labels: string[]) =>
  tree.root.findAll(
    (n) =>
      n.props.accessibilityRole === 'button' &&
      typeof n.props.onPress === 'function' &&
      labels.includes(n.props.accessibilityLabel),
  );

afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
});

describe('TextInput password toggle (012)', () => {
  it('flips the secure state and the label, in both presentations', async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    for (const presentation of ['default', 'grouped'] as const) {
      const tree = await render(
        <TextInput label="كلمة السر" presentation={presentation} secureTextEntry value="secret1" />,
      );
      const labels = [ar.passwordToggle.show, ar.passwordToggle.hide];
      const input = () => tree.root.findByType(RNTextInput);
      expect(input().props.secureTextEntry).toBe(true);
      expect(toggles(tree, labels)[0]!.props.accessibilityLabel).toBe(ar.passwordToggle.show);

      await act(async () => toggles(tree, labels)[0]!.props.onPress());
      expect(input().props.secureTextEntry).toBe(false);
      expect(toggles(tree, labels)[0]!.props.accessibilityLabel).toBe(ar.passwordToggle.hide);

      await act(async () => toggles(tree, labels)[0]!.props.onPress());
      expect(input().props.secureTextEntry).toBe(true);
      expect(toggles(tree, labels)[0]!.props.accessibilityLabel).toBe(ar.passwordToggle.show);
    }
  });

  it('uses the English labels in English', async () => {
    await act(async () => {
      await i18n.changeLanguage('en');
    });
    const tree = await render(<TextInput label="Password" secureTextEntry value="" />);
    const labels = [en.passwordToggle.show, en.passwordToggle.hide];
    expect(toggles(tree, labels)[0]!.props.accessibilityLabel).toBe('Show password');
    await act(async () => toggles(tree, labels)[0]!.props.onPress());
    expect(toggles(tree, labels)[0]!.props.accessibilityLabel).toBe('Hide password');
  });

  it('keeps the text left-aligned LTR and the eye at the right, in both languages', async () => {
    for (const [lng, label] of [
      ['ar', ar.passwordToggle.show],
      ['en', en.passwordToggle.show],
    ] as const) {
      await act(async () => {
        await i18n.changeLanguage(lng);
      });
      for (const presentation of ['default', 'grouped'] as const) {
        const tree = await render(
          <TextInput label="p" presentation={presentation} secureTextEntry value="" />,
        );
        // The row whose last child is the eye; an LTR row puts that child at the right.
        const row = tree.root.find(
          (n) => n.type === View && n.props.children?.[1]?.props?.accessibilityLabel === label,
        );
        expect(StyleSheet.flatten(row.props.style).direction).toBe('ltr');
        expect(StyleSheet.flatten(row.props.children[0].props.style).paddingRight).toBeGreaterThan(
          0,
        );
        const style = StyleSheet.flatten(tree.root.findByType(RNTextInput).props.style);
        expect(style.textAlign).toBe('left');
        expect(style.writingDirection).toBe('ltr');
      }
    }
  });

  it('keeps each field independent', async () => {
    const tree = await render(
      <View>
        <TextInput label="a" secureTextEntry value="1" />
        <TextInput label="b" secureTextEntry value="2" />
      </View>,
    );
    const labels = [ar.passwordToggle.show, ar.passwordToggle.hide];
    await act(async () => toggles(tree, labels)[0]!.props.onPress());
    expect(tree.root.findAllByType(RNTextInput).map((n) => n.props.secureTextEntry)).toEqual([
      false,
      true,
    ]);
  });

  it('adds no toggle to a plain field', async () => {
    const tree = await render(<TextInput label="الاسم" value="" />);
    expect(toggles(tree, [ar.passwordToggle.show, ar.passwordToggle.hide])).toHaveLength(0);
    expect(tree.root.findByType(RNTextInput).props.secureTextEntry).toBe(false);
  });
});
