// Zaki, Dec 31: every field's placeholder is one size, `TextInput`'s; values keep their own.
import { StyleSheet, Text, TextInput as RNTextInput } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { FormSelector } from '@/components/FormSelector';
import { ReceiptRow } from '@/components/ReceiptCard';
import { TextInput } from '@/components/TextInput';
import { ReceiptTextInput } from '@/features/transactions/ReceiptForm';
import i18n from '@/i18n';

let tree: ReactTestRenderer | null = null;

afterEach(async () => {
  act(() => tree?.unmount());
  tree = null;
  await i18n.changeLanguage('ar');
});

const render = (element: React.ReactElement) => {
  act(() => {
    tree = create(element);
  });
};

const sizeOf = (words: string) =>
  StyleSheet.flatten(
    tree!.root.findAllByType(Text).find((n) => n.props.children === words)!.props.style,
  ).fontSize;

describe.each(['ar', 'en'])('%s', (language) => {
  beforeEach(async () => {
    await i18n.changeLanguage(language);
  });

  test('a text field, a selector and a receipt row have one placeholder size', () => {
    render(<TextInput presentation="grouped" label="name" placeholder="empty" value="" />);
    const size = sizeOf('empty');
    expect(size).toBe(13);
    render(<FormSelector icon="tag" label="type" placeholder="empty" value={null} />);
    expect(sizeOf('empty')).toBe(size);
    render(<ReceiptRow label="person" placeholder="empty" />);
    expect(sizeOf('empty')).toBe(size);
  });

  test('a receipt field takes it while empty, and its own size once typed', () => {
    const inputSize = () =>
      StyleSheet.flatten(tree!.root.findByType(RNTextInput).props.style).fontSize;
    render(<ReceiptTextInput placeholder="empty" value="" />);
    expect(inputSize()).toBe(13);
    render(<ReceiptTextInput placeholder="empty" value="typed" />);
    expect(inputSize()).toBe(14.5);
  });
});
