// What a tap on a notification opens (spec 020, Finding 6), on the real navigator, and booking again
// when a backup ends with the app still open (Finding 5).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExpoRoot, router, Stack, type Href } from 'expo-router';
import { navigationRef } from 'expo-router/build/global-state/navigationRef';
import { inMemoryContext } from 'expo-router/build/testing-library/context-stubs';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { backupStateKey } from '@/features/backup/useBackup';
import { NotificationsRunner } from '@/features/notifications/NotificationsRunner';
import { markHomeShown } from '@/features/startup/afterHome';
import { resetDeviceIdCache, writeBackupState } from '@/services/backup/deviceState';
import { eraseNotifications } from '@/services/notifications/bookings';
import { saveNotificationPrefs } from '@/services/notifications/notificationPrefs';

import { type LocalHarness, openLocalHarness } from '../../helpers/localStoreHarness';
import {
  notificationsState,
  resetNotificationsMock,
  tapNotification,
} from '../../mocks/notifications';
import { resetSecureStoreMock } from '../../mocks/secureStore';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-crypto', () => ({
  randomUUID: () => jest.requireActual('node:crypto').randomUUID(),
}));
const mockCheck = jest.fn(async (..._args: unknown[]) => undefined);
jest.mock('@/features/updates/apkUpdate', () => ({
  ...jest.requireActual('@/features/updates/apkUpdate'),
  checkApkUpdate: (...args: unknown[]) => mockCheck(...args),
}));

const page = (name: string) =>
  function Page() {
    return <Text>{name}</Text>;
  };
const AppLayout = () => (
  <>
    <Stack />
    <NotificationsRunner />
  </>
);

let h: LocalHarness;
let tree: ReactTestRenderer;
let qc: QueryClient;

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0));
  });

async function launch() {
  qc = new QueryClient();
  const Root = () => (
    <QueryClientProvider client={qc}>
      <Stack />
    </QueryClientProvider>
  );
  const context = inMemoryContext({
    _layout: Root,
    '(app)/_layout': AppLayout,
    '(app)/(tabs)/_layout': () => <Stack />,
    '(app)/(tabs)/index': page('home'),
    '(app)/(tabs)/settings': page('settings'),
    '(app)/backup': page('backup'),
    '(app)/about': page('about'),
    '(app)/person/[id]/index': page('person'),
    '(app)/transaction/new': page('form'),
  });
  await act(async () => void (tree = create(<ExpoRoot context={context} location="/" />)));
  await settle();
}

type State = { routes: { name: string; state?: State }[] };
/** The screens open in the app's stack, from the bottom up. */
const open = () => {
  const find = (state?: State): State | undefined => {
    for (const r of state?.routes ?? []) {
      const found = r.name === '(app)' ? r.state : find(r.state);
      if (found) return found;
    }
  };
  return find(navigationRef.getRootState() as State)!.routes.map((r) => r.name);
};
const go = async (href: string) => {
  await act(async () => router.push(href as Href));
  await settle();
};
const tap = async (target: 'home' | 'backup') => {
  await act(async () => tapNotification({ target }));
  await settle();
};

beforeEach(async () => {
  await AsyncStorage.clear();
  resetSecureStoreMock();
  resetDeviceIdCache();
  resetNotificationsMock();
  mockCheck.mockClear();
  notificationsState.permission = { granted: true, canAskAgain: true, status: 'granted' };
  h = await openLocalHarness();
  await h.seedPerson({ name: 'Amal' });
});
afterEach(async () => {
  await act(async () => tree.unmount());
  qc.clear();
  h.close();
});

describe('Finding 6: a tap', () => {
  test('a reminder opens the account screen once, however often it is tapped', async () => {
    await launch();
    await tap('backup');
    expect(open()).toEqual(['(tabs)', 'backup']);
    await tap('backup');
    expect(open()).toEqual(['(tabs)', 'backup']);
  });

  test('a new version goes back to the Home that is there, and looks for it again', async () => {
    await launch();
    await go('/person/a');
    await go('/about');
    await tap('home');
    expect(open()).toEqual(['(tabs)']);
    await tap('home');
    expect(open()).toEqual(['(tabs)']);
    expect(mockCheck).toHaveBeenCalledWith(expect.any(Number), true);
  });

  test('a form that is open stays, with what was typed, under any screen', async () => {
    await launch();
    await go('/transaction/new');
    await tap('home');
    expect(open()).toEqual(['(tabs)', 'transaction/new']);
    expect(mockCheck).toHaveBeenCalled();
    await tap('backup');
    await tap('home');
    expect(open()).toEqual(['(tabs)', 'transaction/new', 'backup']);
  });

  test('the tap that opened the app opens its screen', async () => {
    notificationsState.lastResponse = {
      notification: { request: { content: { data: { target: 'backup' } } } },
    };
    await launch();
    expect(open()).toEqual(['(tabs)', 'backup']);
  });

  test('a tap is not remembered for the next start', async () => {
    await launch();
    await tap('backup');
    expect(notificationsState.lastResponse).toBeNull();
    await act(async () => tree.unmount());
    qc.clear();
    await launch();
    expect(open()).toEqual(['(tabs)']);
  });

  test('nor is one made while no notebook was open, once the account is deleted', async () => {
    tapNotification({ target: 'backup' });
    await eraseNotifications();
    await launch();
    expect(open()).toEqual(['(tabs)']);
  });
});

test('Finding 5: a backup that ends with the app open takes the reminders away', async () => {
  await saveNotificationPrefs({ enabled: true, asked: true });
  await writeBackupState({ linkedEmail: 'me@example.com' });
  await launch();
  await act(async () => markHomeShown());
  await settle();
  await settle();
  expect(notificationsState.scheduled.size).toBe(1);

  // As every backup, restore and link does when it ends: the state is written, then read again.
  await writeBackupState({ lastStamp: await h.store.changeStamp(), lastSuccessAt: Date.now() });
  await act(async () => qc.invalidateQueries({ queryKey: backupStateKey }));
  await settle();
  expect(notificationsState.scheduled.size).toBe(0);
});
