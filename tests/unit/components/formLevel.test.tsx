// Zaki, Dec 31: a form's title and typed name sit level with the icon beside them.
import { StyleSheet, Text, TextInput as RNTextInput, View, type ViewStyle } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { FormHero } from '@/components/FormHero';
import { TextInput } from '@/components/TextInput';
import i18n from '@/i18n';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | null = null;

afterEach(async () => {
  act(() => tree?.unmount());
  tree = null;
  await act(async () => void (await i18n.changeLanguage('ar')));
});

const moveOf = (node: ReactTestInstance) => {
  const style = StyleSheet.flatten(node.props.style) as ViewStyle;
  return (style.transform as { translateY: number }[] | undefined)?.[0].translateY ?? 0;
};

async function render(element: React.ReactElement, language: string) {
  await act(async () => void (await i18n.changeLanguage(language)));
  await act(async () => {
    tree = create(element);
  });
}

test.each([
  ['ar', 24 * 0.16 * 1.2],
  ['en', 0],
])('%s: a form hero lowers its title and the line under it together', async (language, drop) => {
  await render(
    <FormHero
      title="name"
      titlePlaceholder="title"
      caption="caption"
      captionPlaceholder="caption"
      icon="cake"
      iconFaded={false}
      notes=""
      noteOpen={false}
      onNoteOpenChange={() => undefined}
    />,
    language,
  );
  const title = tree!.root.findAllByType(Text).find((n) => n.props.children === 'name')!;
  let identity = title.parent!;
  while (identity.type !== View) identity = identity.parent!;
  // Scaled with the phone's font size, as the title is.
  const scale = require('react-native').Dimensions.get('window').fontScale;
  expect(moveOf(identity)).toBeCloseTo(drop * scale);
});

test.each([
  ['beside an icon', <TextInput key="a" presentation="grouped" leadingIcon="user" label="n" />, 2],
  ['alone', <TextInput key="b" presentation="grouped" label="n" />, 0],
  [
    'beside a dial code',
    <TextInput key="c" presentation="grouped" leading={<View />} label="n" />,
    0,
  ],
])('en: typed words %s', async (_, element, drop) => {
  await render(element, 'en');
  expect(moveOf(tree!.root.findByType(RNTextInput))).toBe(drop);
});
