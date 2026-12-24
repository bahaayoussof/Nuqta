// Zaki, Dec 24: a note runs in its own language's direction, not the app's: the occasion's notes
// card and the transaction's note row (the person's card is in heroCards.test.tsx).
import { StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { NotesCard } from '@/components/NotesCard';
import { ReceiptRow } from '@/components/ReceiptCard';
import i18n from '@/i18n';

let tree: ReactTestRenderer | null = null;

afterEach(async () => {
  act(() => tree?.unmount());
  tree = null;
  await i18n.changeLanguage('ar');
});

const styleOf = (value: string) =>
  StyleSheet.flatten(
    tree!.root.findAllByType(Text).find((n) => n.props.children === value)!.props.style,
  );

const ARABIC = 'اتبعت مع أخوه';
const ENGLISH = 'Sent with his brother';

test.each([
  ['ar', ARABIC, 'rtl'],
  ['ar', ENGLISH, 'ltr'],
  ['en', ARABIC, 'rtl'],
  ['en', ENGLISH, 'ltr'],
])('%s app: "%s" runs %s', async (language, note, direction) => {
  await i18n.changeLanguage(language);
  act(() => {
    tree = create(<NotesCard title="title" text={note} />);
  });
  expect(styleOf(note)).toMatchObject({ direction, alignSelf: 'stretch' });
  act(() => tree?.unmount());
  act(() => {
    tree = create(<ReceiptRow label="label" value={note} wholeText />);
  });
  expect(styleOf(note).direction).toBe(direction);
});

test('any other row stays with the app, a name in the other language too', () => {
  act(() => {
    tree = create(<ReceiptRow label="label" value={ENGLISH} />);
  });
  expect(styleOf(ENGLISH).direction).toBeUndefined();
});
