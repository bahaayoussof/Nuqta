// App lock (Dec 22): the stored choice, the phone's screen-lock check, and how each answer of the
// phone's prompt is read. expo-local-authentication is mocked in tests/setup.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

import {
  APP_LOCK_KEY,
  authenticate,
  isAuthenticating,
  loadAppLock,
  LOCK_AFTER_MS,
  LOCK_MODES,
  parseAppLock,
  phoneHasScreenLock,
  saveAppLock,
} from '@/features/appLock/appLock';

const authMock = LocalAuthentication.authenticateAsync as jest.Mock;
const levelMock = LocalAuthentication.getEnrolledLevelAsync as jest.Mock;

beforeEach(async () => {
  await AsyncStorage.clear();
  authMock.mockReset().mockResolvedValue({ success: true });
  levelMock.mockReset().mockResolvedValue(3);
});

describe('stored choice', () => {
  test('missing → off; each time choice is saved as itself; off removes the key', async () => {
    expect(await loadAppLock()).toBeNull();
    for (const mode of LOCK_MODES) {
      await saveAppLock(mode);
      expect(await AsyncStorage.getItem(APP_LOCK_KEY)).toBe(mode);
      expect(await loadAppLock()).toBe(mode);
    }
    await saveAppLock(null);
    expect(await AsyncStorage.getItem(APP_LOCK_KEY)).toBeNull();
    expect(await loadAppLock()).toBeNull();
  });

  test("the first test build's 'on' and 'leave' read as immediate", () => {
    expect(parseAppLock('on')).toBe('immediate');
    expect(parseAppLock('leave')).toBe('immediate');
  });

  test('an unknown value or a read error is off', async () => {
    await AsyncStorage.setItem(APP_LOCK_KEY, 'yes');
    expect(await loadAppLock()).toBeNull();
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('io'));
    expect(await loadAppLock()).toBeNull();
  });

  test('times away: 0, 15 minutes, 1 hour, never while the app stays alive', () => {
    expect(LOCK_AFTER_MS).toEqual({
      immediate: 0,
      '15m': 900_000,
      '1h': 3_600_000,
      close: Infinity,
    });
  });
});

describe('phoneHasScreenLock', () => {
  test.each([
    [0, false],
    [1, true],
    [2, true],
    [3, true],
  ])('enrolled level %i → %s', async (level, expected) => {
    levelMock.mockResolvedValue(level);
    expect(await phoneHasScreenLock()).toBe(expected);
  });

  test('a native error counts as no screen lock', async () => {
    levelMock.mockRejectedValue(new Error('no activity'));
    expect(await phoneHasScreenLock()).toBe(false);
  });
});

describe('authenticate', () => {
  test('asks with the phone PIN as the way around fingerprint and face', async () => {
    expect(await authenticate('Unlock Nuqta')).toBe('ok');
    expect(authMock).toHaveBeenCalledWith({
      promptMessage: 'Unlock Nuqta',
      disableDeviceFallback: false,
      biometricsSecurityLevel: 'weak',
      requireConfirmation: false,
    });
  });

  test.each([
    ['user_cancel', 'cancelled'],
    ['system_cancel', 'cancelled'],
    ['app_cancel', 'cancelled'],
    ['user_fallback', 'cancelled'],
    ['lockout', 'lockout'],
    ['not_enrolled', 'no_screen_lock'],
    ['passcode_not_set', 'no_screen_lock'],
    ['not_available', 'failed'],
    ['unknown', 'failed'],
  ])('error %s → %s', async (error, outcome) => {
    authMock.mockResolvedValue({ success: false, error });
    expect(await authenticate('x')).toBe(outcome);
  });

  test('a rejected call is failed, and the flag is cleared', async () => {
    authMock.mockRejectedValue(new Error('missing activity'));
    expect(await authenticate('x')).toBe('failed');
    expect(isAuthenticating()).toBe(false);
  });

  test('one prompt at a time: a second call while one is up is cancelled', async () => {
    let answer!: (r: { success: true }) => void;
    authMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const first = authenticate('x');
    expect(isAuthenticating()).toBe(true);
    expect(await authenticate('x')).toBe('cancelled');
    answer({ success: true });
    expect(await first).toBe('ok');
    expect(isAuthenticating()).toBe(false);
    expect(authMock).toHaveBeenCalledTimes(1);
  });
});
