// In-app privacy policy (Dec 12): the published policy, bundled for offline reading, in the app's
// language; its links open, and the last line opens the public page Google and Play link to.
import { Linking, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import PrivacyPolicyScreen from '@/app/(app)/privacy';
import { PRIVACY_POLICY } from '@/features/settings/privacyPolicy';
import i18n from '@/i18n';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let openURL: jest.SpyInstance;
const mounted: ReactTestRenderer[] = [];

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  mockBack.mockClear();
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

afterEach(async () => {
  await act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
  openURL.mockRestore();
  await i18n.changeLanguage('ar');
});

const render = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<PrivacyPolicyScreen />);
    mounted.push(tree);
  });
  return tree;
};

/** Every Text's own string content (nested link spans joined into their paragraph). */
const plain = (node: unknown): string =>
  typeof node === 'string'
    ? node
    : Array.isArray(node)
      ? node.map(plain).join('')
      : node && typeof node === 'object' && 'props' in node
        ? plain((node as { props: { children?: unknown } }).props.children)
        : '';
const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => plain(n.props.children));
const link = (tree: ReactTestRenderer, label: string) =>
  tree.root.find(
    (n) =>
      n.type === Text && n.props.accessibilityRole === 'link' && plain(n.props.children) === label,
  );

test('Arabic: the whole policy, in order, with the deletion and support wording', async () => {
  const tree = await render();
  const all = texts(tree);
  const ar = PRIVACY_POLICY.ar;
  expect(all).toContain(ar.title);
  expect(all).toContain(ar.effective);
  const headings = ar.sections.map((s) => all.indexOf(s.heading));
  expect(headings.every((i) => i > 0)).toBe(true);
  expect(headings).toEqual([...headings].sort((a, b) => a - b));
  expect(ar.sections.map((s) => s.heading)).toEqual(
    expect.arrayContaining(['الاحتفاظ بالبيانات وحذفها', 'رسائل التواصل']),
  );
  expect(all.join('\n')).toContain('يحتفظ التطبيق بآخر 3 نسخ في Drive');
  expect(all.join('\n')).toContain('baha2.youssef@gmail.com');
  expect(all.join('\n')).toContain('إلا صورًا تختارها أنت لترفقها برسالة دعم');
});

test('English follows the app language', async () => {
  await i18n.changeLanguage('en');
  const all = texts(await render());
  expect(all).toContain('Nuqta Privacy Policy');
  expect(all).toContain('Keeping and deleting your data');
  expect(all.join('\n')).toContain('except photos you choose to attach to a support message');
  expect(all).not.toContain(PRIVACY_POLICY.ar.title);
});

// Zaki, Dec 24: the Arabic sat at the left edge. In a right-to-left layout Android reads
// `textAlign: 'right'` as the end edge, so the screen sets none and lets the layout align it.
test.each([
  ['ar', '\u200F'],
  ['en', '\u200E'],
] as const)(
  '%s: no text sets its own side, and every line opens in the language',
  async (lng, mark) => {
    await i18n.changeLanguage(lng);
    const tree = await render();
    for (const node of tree.root.findAllByType(Text)) {
      const { textAlign } = StyleSheet.flatten(node.props.style) ?? {};
      expect([undefined, 'center']).toContain(textAlign); // the header's title is centred
    }
    const contact = texts(tree).find((s) => s.includes('Bahaa Youssof\n'))!;
    const lines = contact.split('\n');
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.startsWith(mark)).toBe(true);
  },
);

test('links in the text open; the last line opens the public page', async () => {
  const tree = await render();
  await act(async () => link(tree, 'myaccount.google.com/permissions').props.onPress());
  expect(openURL).toHaveBeenLastCalledWith('https://myaccount.google.com/permissions');
  await act(async () => link(tree, 'baha2.youssef@gmail.com').props.onPress());
  expect(openURL).toHaveBeenLastCalledWith('mailto:baha2.youssef@gmail.com');

  const all = texts(tree);
  expect(all[all.length - 1]).toBe('افتح السياسة على الموقع');
  await act(async () => link(tree, 'افتح السياسة على الموقع').props.onPress());
  expect(openURL).toHaveBeenLastCalledWith('https://bahaa.qzz.io/nuqta/privacy/');
});

test('Back returns', async () => {
  const tree = await render();
  await act(async () =>
    tree.root
      .find((n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === 'رجوع')
      .props.onPress(),
  );
  expect(mockBack).toHaveBeenCalledTimes(1);
});
