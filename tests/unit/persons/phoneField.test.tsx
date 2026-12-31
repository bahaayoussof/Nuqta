// The country follows a number typed with its code, and the code leaves the field (Zaki, Dec 25).
import { useState } from 'react';
import { FlatList, StyleSheet, Text, TextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { PhoneField } from '@/features/persons/PhoneField';
import { defaultCountry, type CountryCode } from '@/lib/phone';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer;
const onBlur = jest.fn();

function Field({ text, country }: { text: string; country: CountryCode }) {
  const [value, setValue] = useState(text);
  const [code, setCode] = useState(country);
  return (
    <PhoneField
      label="phone"
      value={value}
      onChangeText={setValue}
      onBlur={onBlur}
      country={code}
      onCountryChange={setCode}
      countryTitle="country"
      searchPlaceholder="search"
      closeAccessibilityLabel="close"
      noResultsText="none"
    />
  );
}

const show = (text = '', country: CountryCode = 'EG') =>
  act(async () => {
    tree = create(<Field text={text} country={country} />);
  });
const now = () => {
  const { value, country } = tree.root.findByType(PhoneField).props;
  return { text: value, country };
};
const input = () => tree.root.findAllByType(TextInput)[0];
const type = (text: string) => act(async () => input().props.onChangeText(text));
const typeKeys = async (keys: string) => {
  for (const key of keys) await type(now().text + key);
};
const leave = () => act(async () => input().props.onBlur({}));
const pick = async (country: CountryCode) => {
  await act(async () =>
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress)
      .find((n) => String(n.props.accessibilityLabel).startsWith('country:'))!
      .props.onPress(),
  );
  const list = tree.root.findByType(FlatList).props;
  const item = list.data.find((it: { code: string }) => it.code === country);
  await act(async () => list.renderItem({ item, index: 0 }).props.onPress());
};

afterEach(async () => {
  await act(async () => tree.unmount());
  onBlur.mockClear();
});

test.each(['+966501234567', '00966501234567', '966501234567', '٩٦٦٥٠١٢٣٤٥٦٧'])(
  '%s, typed or pasted, becomes the number alone in Saudi Arabia',
  async (number) => {
    await show();
    await typeKeys(number);
    expect(now()).toEqual({ text: '050 123 4567', country: 'SA' });
    await type('');
    await pick('EG');
    await type(number);
    expect(now()).toEqual({ text: '050 123 4567', country: 'SA' });
  },
);

test('while it is typed the text does not jump, and a local number keeps the country', async () => {
  await show();
  await typeKeys('+96650123456');
  expect(now().text.replace(/\D/g, '')).toBe('96650123456');
  await type('');
  await pick('EG');
  await typeKeys('01012345678');
  expect(now()).toEqual({ text: '010 12345678', country: 'EG' });
  await leave();
  expect(now()).toEqual({ text: '010 12345678', country: 'EG' });
});

test('deleting a digit after the change leaves the code out', async () => {
  await show();
  await type('966501234567');
  await type('050 123 456');
  expect(now()).toEqual({ text: '050 123 456', country: 'SA' });
  await typeKeys('7');
  expect(now()).toEqual({ text: '050 123 4567', country: 'SA' });
});

test('a short number with its code waits for the field to be left', async () => {
  await show();
  await typeKeys('9613123456');
  expect(now().country).toBe('EG');
  await leave();
  expect(now()).toEqual({ text: '03 123 456', country: 'LB' });
  expect(onBlur).toHaveBeenCalledTimes(1);
});

test('a stored number that is only looked at does not change', async () => {
  await show('966501234567');
  await leave();
  expect(now()).toEqual({ text: '966501234567', country: 'EG' });
});

test('the country chosen by hand wins', async () => {
  await show();
  await type('+966501234567');
  await pick('EG');
  await leave();
  expect(now()).toEqual({ text: '050 123 4567', country: 'EG' });
  // Countries that share a code: a number typed with none stays in the one chosen.
  await type('');
  await pick('CA');
  await typeKeys('2125550198');
  expect(now()).toEqual({ text: '(212) 555-0198', country: 'CA' });
});

test('one row per country in one list, the device country first', async () => {
  await show();
  await act(async () =>
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress)
      .find((n) => String(n.props.accessibilityLabel).startsWith('country:'))!
      .props.onPress(),
  );
  const { data, getItemLayout } = tree.root.findByType(FlatList).props;
  const codes = data.map((c: { code: string }) => c.code);
  expect(codes[0]).toBe(defaultCountry());
  expect(new Set(codes).size).toBe(codes.length);
  // No scroll bar anywhere in the app (Zaki, Dec 31).
  expect(tree.root.findByType(FlatList).props.showsVerticalScrollIndicator).toBe(false);
  expect(getItemLayout(data, 2)).toEqual({ length: 44, offset: 88, index: 2 });
});

test('the selected country is shaded and bold, with no tick', async () => {
  await show();
  await act(async () =>
    tree.root
      .findAll((n) => n.props.accessibilityRole === 'button' && n.props.onPress)
      .find((n) => String(n.props.accessibilityLabel).startsWith('country:'))!
      .props.onPress(),
  );
  const selected = tree.root.findAll(
    (n) => n.props.accessibilityRole === 'radio' && n.props.accessibilityState?.selected === true,
  )[0];
  expect(selected.props.accessibilityLabel).toContain('+20');
  const weights = selected
    .findAllByType(Text)
    .map((n) => StyleSheet.flatten(n.props.style)?.fontWeight)
    .filter(Boolean);
  expect(weights).toHaveLength(2);
  expect(tree.root.findAllByProps({ name: 'check' })).toHaveLength(0);
});
