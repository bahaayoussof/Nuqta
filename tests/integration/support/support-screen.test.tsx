// Help and support form (Dec 12): name prefilled and editable, the message is required, sending
// hands the built mail to the send step, a picture can be added and removed, and with no mail app
// the address is shown with a copy button.
// Spec 022: the message stays after the mail app (DC-001), the copy button copies the whole message
// (DC-004), closing with something typed asks first (DC-005), the app's copies of picked photos are
// deleted once the form doesn't need them (DC-006), and the mail names Android 15, not 35 (DC-007).
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Image, Platform, Text } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import SupportScreen from '@/app/(app)/support';
import { BottomSheet } from '@/components/BottomSheet';
import { DiscardSheet } from '@/components/DiscardSheet';
import { TextInput } from '@/components/TextInput';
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
jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  deleteAsync: jest.fn(),
}));

const send = sendSupportMessage as jest.Mock;
const pick = ImagePicker.launchImageLibraryAsync as jest.Mock;
const copy = Clipboard.setStringAsync as jest.Mock;
const remove = FileSystem.deleteAsync as jest.Mock;
const picked = (name: string) => `file:///cache/ImagePicker/${name}.jpg`;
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
  remove.mockReset().mockResolvedValue(undefined);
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

const noMailSheet = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(BottomSheet).find((n) => n.props.title === s('noMailTitle'))!;

test('DC-004: no mail app → the whole message and the address can be copied', async () => {
  mockSavedName = 'زكي';
  send.mockResolvedValue('unavailable');
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('send'));
  const sheet = noMailSheet(tree);
  expect(sheet.props.visible).toBe(true);
  expect(sheet.props.message).toBe(s('noMailBody', { email: 'baha2.youssef@gmail.com' }));
  expect(sheet.props.primaryAction.label).toBe(s('copyMessage'));
  await act(async () => sheet.props.primaryAction.onPress());
  const draft = send.mock.calls[0][0];
  expect(copy).toHaveBeenCalledWith(
    [
      s('copyTo', { email: 'baha2.youssef@gmail.com' }),
      s('copySubject', { subject: draft.subject }),
      '',
      draft.body,
    ].join('\n'),
  );
  expect(copy.mock.calls[0][0]).toContain('سؤال');
  expect(noMailSheet(tree).props.visible).toBe(false);
  expect(texts(tree.root)).toContain(s('copied'));
  // The form keeps the text.
  expect(field(tree, s('message')).props.value).toBe('سؤال');
});

test('closing returns to Settings', async () => {
  const tree = await render();
  await press(tree, s('close'));
  expect(mockBack).toHaveBeenCalledTimes(1);
});

const discard = (tree: ReactTestRenderer) => tree.root.findByType(DiscardSheet);

test('DC-005: closing with a message or a photo asks first; Stay keeps it, Close leaves', async () => {
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('close'));
  expect(mockBack).not.toHaveBeenCalled();
  expect(discard(tree).props.visible).toBe(true);
  await act(async () => discard(tree).props.onStay());
  expect(discard(tree).props.visible).toBe(false);
  expect(field(tree, s('message')).props.value).toBe('سؤال');

  await type(tree, s('message'), '');
  pick.mockResolvedValue({ canceled: false, assets: [{ uri: picked('p') }] });
  await press(tree, s('addImage'));
  await press(tree, s('close'));
  expect(discard(tree).props.visible).toBe(true);
  await act(async () => discard(tree).props.onDiscard());
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('DC-001 + DC-005: after the mail app the message stays, so closing still asks', async () => {
  send.mockResolvedValue('opened');
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('send'));
  expect(texts(tree.root)).toContain(s('opened'));
  await press(tree, s('close'));
  expect(mockBack).not.toHaveBeenCalled();
  expect(discard(tree).props.visible).toBe(true);
});

test("DC-006: a removed photo's copy is deleted, the rest when the form closes, none after mail", async () => {
  pick.mockResolvedValue({
    canceled: false,
    assets: [{ uri: picked('1') }, { uri: picked('2') }, { uri: 'file:///elsewhere/3.jpg' }],
  });
  send.mockResolvedValue('opened');
  const tree = await render();
  await type(tree, s('message'), 'سؤال');
  await press(tree, s('addImage'));
  await act(async () => {
    await tree.root
      .findAll(
        (n) =>
          typeof n.props?.onPress === 'function' && n.props.accessibilityLabel === s('removeImage'),
      )[0]
      .props.onPress();
  });
  expect(remove).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith(picked('1'), { idempotent: true });

  // Back from the mail app: it may still be reading them.
  await press(tree, s('send'));
  expect(send.mock.calls[0][0].imageUris).toEqual([picked('2'), 'file:///elsewhere/3.jpg']);
  expect(remove).toHaveBeenCalledTimes(1);

  // The form goes: only the app's own copy is deleted.
  await act(async () => tree.unmount());
  mounted.splice(0);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(remove).toHaveBeenLastCalledWith(picked('2'), { idempotent: true });
});

test("DC-007: the mail names Android's own version and the quick update", async () => {
  const realOS = Platform.OS;
  const realConstants = Object.getOwnPropertyDescriptor(Platform, 'constants');
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
  Object.defineProperty(Platform, 'constants', {
    get: () => ({ Release: '15' }),
    configurable: true,
  });
  try {
    send.mockResolvedValue('opened');
    const tree = await render();
    await type(tree, s('message'), 'سؤال');
    await press(tree, s('send'));
    const body: string = send.mock.calls[0][0].body;
    expect(body).toContain(
      i18n.t('settings:support.mail.device', { os: 'Android', version: '15' }),
    );
    // A test run has no quick update, so the mail says so.
    expect(body).toContain(i18n.t('settings:support.mail.noUpdate'));
  } finally {
    Object.defineProperty(Platform, 'OS', { get: () => realOS, configurable: true });
    if (realConstants) Object.defineProperty(Platform, 'constants', realConstants);
  }
});
