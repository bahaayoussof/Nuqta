import { StyleSheet, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Card } from '@/design-system/Card';
import { FormGroup } from '@/design-system/FormGroup';
import { FormSelector } from '@/design-system/FormSelector';
import { TextInput } from '@/design-system/TextInput';
import { radius } from '@/design-system/tokens';
import '@/i18n';

let tree: ReactTestRenderer | null = null;
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
});

const render = (el: React.ReactElement) => {
  act(() => {
    tree = create(el);
  });
  return tree!;
};

/** The frame of each grouped row: the view that paints the row's own border. */
const frames = (r: ReactTestRenderer) =>
  r.root
    .findAll((n) => typeof n.type === 'string' && n.props.style !== undefined)
    .map((n) => StyleSheet.flatten(n.props.style))
    .filter((s) => s && s.borderWidth !== undefined && s.backgroundColor !== undefined);

const corners = (s: Record<string, unknown>) => [
  s.borderTopLeftRadius,
  s.borderTopRightRadius,
  s.borderBottomLeftRadius,
  s.borderBottomRightRadius,
];

// Owner, Dec 22: the card clips again (a pressed row's background, a sheet's scrolling content),
// and grouped inputs round their own frame to the card's corners so their border stays closed.
test('Card clips its content to its corners', () => {
  const r = render(
    <Card>
      <View />
    </Card>,
  );
  const style = StyleSheet.flatten(r.root.findAllByType(View)[0].props.style);
  expect(style.overflow).toBe('hidden');
  expect(style.borderRadius).toBe(radius.lg);
});

test('grouped rows take the card radius where they meet its corners, and md between rows', () => {
  const r = render(
    <FormGroup>
      <TextInput presentation="grouped" label="Name" value="" onChangeText={() => {}} />
      <FormSelector icon="calendar" label="Date" placeholder="" value="Today" onPress={() => {}} />
      <TextInput presentation="grouped" label="Notes" value="" onChangeText={() => {}} />
    </FormGroup>,
  );
  const [first, middle, last] = frames(r);
  expect(corners(first)).toEqual([radius.lg, radius.lg, radius.md, radius.md]);
  expect(corners(middle)).toEqual([radius.md, radius.md, radius.md, radius.md]);
  expect(corners(last)).toEqual([radius.md, radius.md, radius.lg, radius.lg]);
});

test('a grouped input alone in a card (a one-field sheet) takes the card radius on every corner', () => {
  const r = render(
    <Card>
      <TextInput presentation="grouped" label="Name" value="" onChangeText={() => {}} />
    </Card>,
  );
  const [only] = frames(r);
  expect(corners(only)).toEqual([radius.lg, radius.lg, radius.lg, radius.lg]);
});
