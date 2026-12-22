// App lock (Dec 22): a cold start with the lock on opens on the lock screen and asks at once; the
// lock screen stays until the phone's lock says yes; a short trip away only covers the app, a
// trip of 30 s or more locks it again; the prompt's own pause never asks again; Back leaves the
// app. expo-local-authentication is mocked in tests/setup.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppState, BackHandler, Text, type AppStateStatus } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { APP_LOCK_KEY, RELOCK_AFTER_MS } from '@/features/appLock/appLock';
import { AppLockGate } from '@/features/appLock/AppLockGate';
import { PreferencesGate } from '@/features/settings/PreferencesGate';
import i18n from '@/i18n';

const authMock = LocalAuthentication.authenticateAsync as jest.Mock;
const levelMock = LocalAuthentication.getEnrolledLevelAsync as jest.Mock;

let appStateListener: ((next: AppStateStatus) => void) | null = null;
let backListener: (() => boolean | null | undefined) | null = null;
let exitApp: jest.SpyInstance;
let now = 1_000_000;
let qc: QueryClient;
const mounted: ReactTestRenderer[] = [];

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('nuqta.language', 'ar');
  await act(async () => {
    await i18n.changeLanguage('ar');
  });
  qc = new QueryClient();
  authMock.mockReset().mockResolvedValue({ success: true });
  levelMock.mockReset().mockResolvedValue(3);
  appStateListener = null;
  backListener = null;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
    if (type === 'change') appStateListener = listener as (next: AppStateStatus) => void;
    return { remove: () => {} } as ReturnType<typeof AppState.addEventListener>;
  });
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_type, listener) => {
    backListener = listener;
    return {
      remove: () => {
        if (backListener === listener) backListener = null;
      },
    };
  });
  exitApp = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => {});
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(async () => {
  await act(async () => mounted.splice(0).forEach((tree) => tree.unmount()));
  qc.clear();
  jest.restoreAllMocks();
});

/** Lets TanStack's setTimeout(0) notifications and the gate's async unlock settle. */
async function settle(rounds = 5) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function renderApp() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <PreferencesGate>
          <AppLockGate>
            <Text>amounts</Text>
          </AppLockGate>
        </PreferencesGate>
      </QueryClientProvider>,
    );
    mounted.push(tree);
  });
  await settle();
  return tree;
}

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => String(n.props.children));
const lockedTitle = () => i18n.t('settings:appLock.lockedTitle');
const showsLock = (tree: ReactTestRenderer) => texts(tree).includes(lockedTitle());

const pressUnlock = async (tree: ReactTestRenderer) => {
  const button = tree.root.find(
    (n) =>
      typeof n.props?.onPress === 'function' &&
      n.props.accessibilityRole === 'button' &&
      n.findAllByType(Text).some((t) => t.props.children === i18n.t('settings:appLock.unlock')),
  );
  await act(async () => button.props.onPress());
  await settle();
};

const goTo = async (next: AppStateStatus) => {
  await act(async () => appStateListener?.(next));
  await settle();
};

test('lock off: the screens show and nothing asks', async () => {
  const tree = await renderApp();
  expect(texts(tree)).toContain('amounts');
  expect(showsLock(tree)).toBe(false);
  expect(authMock).not.toHaveBeenCalled();
});

test('lock on: a cold start opens on the lock screen, asks at once, and opens on yes', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  let answer!: (r: { success: boolean; error?: string }) => void;
  authMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const tree = await renderApp();
  expect(showsLock(tree)).toBe(true);
  expect(authMock).toHaveBeenCalledWith(
    expect.objectContaining({ promptMessage: i18n.t('settings:appLock.prompt') }),
  );
  await act(async () => answer({ success: true }));
  await settle();
  expect(showsLock(tree)).toBe(false);
  expect(texts(tree)).toContain('amounts');
});

test('cancelled: the lock screen stays and its button asks again', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  authMock.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
  const tree = await renderApp();
  expect(showsLock(tree)).toBe(true);
  await pressUnlock(tree);
  expect(authMock).toHaveBeenCalledTimes(2);
  expect(showsLock(tree)).toBe(false);
});

test('too many tries: says so and stays locked', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  authMock.mockResolvedValueOnce({ success: false, error: 'lockout' });
  const tree = await renderApp();
  expect(showsLock(tree)).toBe(true);
  expect(texts(tree)).toContain(i18n.t('settings:appLock.lockout'));
});

test('the phone lost its screen lock: the notebook opens without asking', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  levelMock.mockResolvedValue(0);
  const tree = await renderApp();
  expect(showsLock(tree)).toBe(false);
  expect(authMock).not.toHaveBeenCalled();
});

test('a short trip away only covers the app; 30 s or more locks it and asks', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  const tree = await renderApp();
  expect(showsLock(tree)).toBe(false);
  authMock.mockClear();

  await goTo('background');
  // Covered: the amounts are hidden, but it is not the lock screen.
  expect(showsLock(tree)).toBe(false);
  expect(
    tree.root.findAll((n) => n.props?.importantForAccessibility === 'no-hide-descendants').length,
  ).toBeGreaterThan(0);
  now += RELOCK_AFTER_MS - 1;
  await goTo('active');
  expect(authMock).not.toHaveBeenCalled();
  expect(showsLock(tree)).toBe(false);

  let answer!: (r: { success: boolean }) => void;
  authMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await goTo('background');
  now += RELOCK_AFTER_MS;
  await goTo('active');
  expect(showsLock(tree)).toBe(true);
  expect(authMock).toHaveBeenCalledTimes(1);
  await act(async () => answer({ success: true }));
  await settle();
  expect(showsLock(tree)).toBe(false);
});

test("the prompt's own pause (PIN screen) never locks or asks again", async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  let answer!: (r: { success: boolean; error?: string }) => void;
  authMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  const tree = await renderApp();
  // The PIN screen pauses the app while the prompt is up.
  await goTo('background');
  now += RELOCK_AFTER_MS * 4;
  await act(async () => answer({ success: false, error: 'user_cancel' }));
  await settle();
  await goTo('active');
  expect(authMock).toHaveBeenCalledTimes(1);
  expect(showsLock(tree)).toBe(true);
});

test('Back on the lock screen leaves the app', async () => {
  await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
  authMock.mockResolvedValueOnce({ success: false, error: 'user_cancel' });
  await renderApp();
  expect(backListener).not.toBeNull();
  let handled: boolean | null | undefined;
  await act(async () => {
    handled = backListener?.();
  });
  expect(handled).toBe(true);
  expect(exitApp).toHaveBeenCalled();
});
