// Zaki, Dec 28: the notifications switch stuttered. It now moves at the tap and stays bright
// while the choice saves (no 0.5 dim in between); a second tap meanwhile does nothing; the saved
// state follows, so a refusal from Android puts it back off.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import SettingsScreen from '@/app/(app)/(tabs)/settings';
import { Toggle } from '@/components/Toggle';
import { loadNotificationPrefs } from '@/services/notifications/notificationPrefs';

import { notificationsState, resetNotificationsMock } from '../../mocks/notifications';
import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: () => undefined,
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.0' } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer;
let qc: QueryClient;

const tick = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

beforeEach(async () => {
  await AsyncStorage.clear();
  resetSecureStoreMock();
  resetNotificationsMock();
  await AsyncStorage.setItem('nuqta.language', 'ar');
  qc = new QueryClient();
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <SettingsScreen />
      </QueryClientProvider>,
    );
  });
  await tick();
  await tick();
});
afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
});

const toggle = () => tree.root.findByType(Toggle);

test('it moves at the tap and stays bright while Android asks; a second tap waits', async () => {
  expect(toggle().props.value).toBe(false);
  let answer!: () => void;
  const request = jest.mocked(Notifications.requestPermissionsAsync);
  const original = request.getMockImplementation()!;
  request.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = () => void original().then(resolve);
      }) as ReturnType<typeof original>,
  );

  await act(async () => toggle().props.onChange(true));
  await tick();
  expect(toggle().props.value).toBe(true);
  expect(toggle().props.disabled).toBe(false);

  // Tapped again while Android's prompt is up: nothing changes.
  await act(async () => toggle().props.onChange(false));
  await tick();
  expect(toggle().props.value).toBe(true);

  await act(async () => answer());
  await tick();
  await tick();
  expect(notificationsState.permission.granted).toBe(true);
  expect(toggle().props.value).toBe(true);
});

test('when Android refuses, it goes back off', async () => {
  notificationsState.requestAnswer = 'deny';
  await act(async () => toggle().props.onChange(true));
  await tick();
  await tick();
  expect(toggle().props.value).toBe(false);
});

// Spec 020, Finding 3: a refusal that Android won't ask about again threw the user into Android's
// settings at once, and kept the choice as on.
describe('a refusal just given is an answer', () => {
  const openSettings = jest.spyOn(Linking, 'openSettings');
  beforeEach(() => openSettings.mockReset().mockResolvedValue());
  afterAll(() => openSettings.mockRestore());
  const tap = async () => {
    await act(async () => toggle().props.onChange(true));
    await tick();
    await tick();
  };

  test.each(['deny', 'block'] as const)(
    '%s: no settings, and the choice is off',
    async (answer) => {
      notificationsState.requestAnswer = answer;
      await tap();
      expect(openSettings).not.toHaveBeenCalled();
      expect(await loadNotificationPrefs()).toMatchObject({ enabled: false, asked: true });
      expect(toggle().props.value).toBe(false);
    },
  );

  test('a later tap, when Android can’t ask any more, opens them, and allowing there is enough', async () => {
    notificationsState.requestAnswer = 'block';
    await tap();
    await tap();
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect((await loadNotificationPrefs()).enabled).toBe(true);
  });
});
