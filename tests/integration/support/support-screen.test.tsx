// Help and support form (Dec 12): name prefilled and editable, the message is required, sending
// hands the built mail to the send step, a picture can be added and removed, and with no mail app
// the address is shown with a copy button.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { Image, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import SupportScreen from '@/app/(app)/support';
import { BottomSheet } from '@/design-system/BottomSheet';
import { TextInput } from '@/design-system/TextInput';
import i18n from '@/i18n';
import { sendSupportMessage } from '@/services/support/supportSender';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack }) }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockSavedName: string | null = null;
let mockGoogleName: string | undefined;
jest.mock('@/features/profile/useProfile', () => ({
  useProfile: () => ({ profile: { displayName: mockSavedName, currency: 'EGP' } }),
}));
jest.mock('@/features/backup/useBackup', () => ({
  useLinkedAccount: () => ({ data: mockGoogleName ? { name: mockGoogleName } : null }),
}));
jest.mock('@/services/support/supportSender', () => ({
  ...jest.requireActual('@/services/support/supportSender'),
  sendSupportMessage: jest.fn(),
}));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

// The first test pays for the screen's first render (React, i18n's settings copy, the sheets),
// which takes about 5 s on a CI runner and went past Jest's default 5 s twice on Dec 19. The
// whole file finishes in about 7 s, so nothing hangs; this only gives that cold start room.
jest.setTimeout(15_000);

const send = sendSupportMessage as jest.Mock;
const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
const copy = Clipboard.setStringAsync as jest.Mock;
const s = (key: string, options?: Record<string, string>) =>
  i18n.t(`settings:support.${key}`, options);

const mounted: ReactTestRenderer[] = [];

beforeEach(async () => {
  await i18n.changeLanguage('ar');
  mockSavedName = null;
  mockGoogleName = undefined;
  send.mockReset();
  pick.mockReset();
  copy.mockReset().mockResolvedValue(true);
  mockBack.mockClear();
});

afterEach(async () => {
  await act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
});

const render = async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={new QueryClient()}>
        <SupportScreen />
      </QueryClientProvider>,
    );
    mounted.push(tree);
  });
  return tree;
};

const field = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAllByType(TextInput).find((n) => n.props.label === label)!;
const texts = (node: ReactTestInstance) =>
  node.findAllByType(Text).map((n) => String(n.props.children));
const pressable = (tree: ReactTestRenderer, label: string) =>
  tree.root.find(
    (n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === label,
  );
const press = (tree: ReactTestRenderer, label: string) =>
  act(async () => {
    await pressable(tree, label).props.onPress();
  });
const type = (tree: ReactTestRenderer, label: string, text: string) =>
  act(async () => field(tree, label).props.onChangeText(text));

test('the name comes from the notebook, else the Google account, and stays editable', async () => {
  mockGoogleName = 'Zaki Google';
  let tree = await render();
  expect(field(tree, s('name')).props.value).toBe('Zaki Google');
  await act(async () => tree.unmount());

  mockSavedName = 'زكي';
  tree = await render();
  expect(field(tree, s('name')).props.value).toBe('زكي');
  await type(tree, s('name'), 'زكي يوسف');
  expect(field(tree, s('name')).props.value).toBe('زكي يوسف');
});

test('an empty message is not sent and asks for it', async () => {
  const tree = await render();
  await press(tree, s('send'));
  expect(send).not.toHaveBeenCalled();
  expect(field(tree, s('message')).props.errorText).toBe(s('messageRequired'));
  await type(tree, s('message'), 'سؤال');
  expect(field(tree, s('message')).props.errorText).toBeUndefined();
});

test('default is question; switching kind swaps the message placeholder and keeps typed text', async () => {
  const tree = await render();
  expect(field(tree, s('message')).props.placeholder).toBe(s('messagePlaceholders.question'));

  await type(tree, s('message'), 'نص مكتوب');
  await act(async () =>
    tree.root
      .find(
        (n) => n.props?.accessibilityRole === 'radio' && texts(n).includes(s('kinds.complaint')),
      )
      .props.onPress(),
  );
  expect(field(tree, s('message')).props.placeholder).toBe(s('messagePlaceholders.complaint'));
  expect(field(tree, s('message')).props.value).toBe('نص مكتوب');
});

test('sending hands the built mail, with the picked pictures, to the mail app', async () => {
  mockSavedName = 'زكي';
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/p.jpg' }] });
  send.mockResolvedValue('sent');
  const tree = await render();
  await act(async () =>
    tree.root
      .find(
        (n) => n.props?.accessibilityRole === 'radio' && texts(n).includes(s('kinds.complaint')),
      )
      .props.onPress(),
  );
  await type(tree, s('message'), 'النسخة مش بتترفع');
  await press(tree, s('addImage'));
  expect(pick).toHaveBeenCalledWith({
    mediaTypes: ['images'],
    quality: 0.7,
    allowsMultipleSelection: true,
    selectionLimit: 5,
  });
  expect(tree.root.findAllByType(Image)[0].props.source).toEqual({ uri: 'file:///cache/p.jpg' });

  await press(tree, s('send'));
  expect(send).toHaveBeenCalledTimes(1);
  const draft = send.mock.calls[0][0];
  expect(draft.subject).toBe('نُقْطَة: شكوى من زكي');
  expect(draft.body).toContain('النسخة مش بتترفع');
  expect(draft.body).toContain('إصدار التطبيق: 1.0.0');
  expect(draft.imageUris).toEqual(['file:///cache/p.jpg']);
  // Sent: the form clears and says so.
  expect(field(tree, s('message')).props.value).toBe('');
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  expect(texts(tree.root)).toContain(s('sent'));
});

test('up to 5 pictures: label shows live count, add tile hides at 5, removing updates count', async () => {
  const tree = await render();
  expect(texts(tree.root)).toContain('صور (اختياري)');

  pick.mockResolvedValueOnce({
    canceled: false,
    assets: [
      { uri: 'file:///cache/1.jpg' },
      { uri: 'file:///cache/2.jpg' },
      { uri: 'file:///cache/3.jpg' },
    ],
  });
  await press(tree, s('addImage'));
  expect(tree.root.findAllByType(Image)).toHaveLength(3);
  expect(texts(tree.root)).toContain('صور (اختياري · \u20663\u2069 من \u20665\u2069)');
  expect(() => pressable(tree, s('addImage'))).not.toThrow();

  pick.mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: 'file:///cache/4.jpg' }, { uri: 'file:///cache/5.jpg' }],
  });
  await press(tree, s('addImage'));
  expect(tree.root.findAllByType(Image)).toHaveLength(5);
  expect(texts(tree.root)).toContain('صور (اختياري · \u20665\u2069 من \u20665\u2069)');
  expect(
    tree.root.findAll(
      (n) => typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === s('addImage'),
    ),
  ).toHaveLength(0);

  await act(async () => {
    await tree.root
      .findAll(
        (n) =>
          typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === s('removeImage'),
      )[0]
      .props.onPress();
  });
  expect(tree.root.findAllByType(Image)).toHaveLength(4);
  expect(texts(tree.root)).toContain('صور (اختياري · \u20664\u2069 من \u20665\u2069)');
  expect(() => pressable(tree, s('addImage'))).not.toThrow();
});

test('a removed picture is not sent; Android shows how to finish in the mail app', async () => {
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/p.jpg' }] });
  send.mockResolvedValue('opened');
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('addImage'));
  await press(tree, s('removeImage'));
  await press(tree, s('send'));
  expect(send.mock.calls[0][0].imageUris).toEqual([]);
  // Not known to be sent: the message stays.
  expect(field(tree, s('message')).props.value).toBe('سؤال');
  expect(texts(tree.root)).toContain(s('opened'));
});

test('no mail app: the address is shown and can be copied', async () => {
  send.mockResolvedValue('unavailable');
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('send'));
  const sheet = tree.root.findByType(BottomSheet);
  expect(sheet.props.visible).toBe(true);
  expect(sheet.props.message).toBe(s('noMailBody', { email: 'baha2.youssef@gmail.com' }));
  await act(async () => sheet.props.primaryAction.onPress());
  expect(copy).toHaveBeenCalledWith('baha2.youssef@gmail.com');
  expect(tree.root.findByType(BottomSheet).props.visible).toBe(false);
  expect(texts(tree.root)).toContain(s('copied'));
});

test('closing returns to Settings', async () => {
  const tree = await render();
  await press(tree, s('close'));
  expect(mockBack).toHaveBeenCalledTimes(1);
});
