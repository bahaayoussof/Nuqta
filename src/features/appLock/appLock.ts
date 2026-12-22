import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';

/**
 * App lock (owner, 2026-12-22): Nuqta opens only after the phone's own lock — fingerprint, face,
 * or the phone's PIN / pattern / password. The app never sees or keeps any of these: Android's
 * BiometricPrompt checks them and only answers yes or no. The choice is per phone, in
 * AsyncStorage, and stays after Delete account like the language and appearance.
 */
export const APP_LOCK_KEY = 'nuqta.appLock';

/**
 * When the lock shows after leaving the app (owner, Dec 22, after his phone test): as soon as the
 * app goes to the background (another app, Home, the screen turning off), after 15 minutes or an
 * hour away, or only when the app opens from scratch. Every choice also locks a fresh start
 * (closed from recent apps, the phone restarted, Android ended the app).
 */
export type LockMode = 'immediate' | '15m' | '1h' | 'close';

export const LOCK_MODES: readonly LockMode[] = ['immediate', '15m', '1h', 'close'];

/** How long away locks the app again; `close` never does while the app stays alive. */
export const LOCK_AFTER_MS: Record<LockMode, number> = {
  immediate: 0,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  close: Infinity,
};

/** Lock off → null. The first test build stored 'on' or 'leave': both read as `immediate`. */
export function parseAppLock(raw: string | null): LockMode | null {
  if (raw === 'on' || raw === 'leave') return 'immediate';
  return LOCK_MODES.includes(raw as LockMode) ? (raw as LockMode) : null;
}

/** Missing, unknown or unreadable → off. */
export async function loadAppLock(): Promise<LockMode | null> {
  try {
    return parseAppLock(await AsyncStorage.getItem(APP_LOCK_KEY));
  } catch {
    return null;
  }
}

export async function saveAppLock(mode: LockMode | null): Promise<void> {
  if (mode) await AsyncStorage.setItem(APP_LOCK_KEY, mode);
  else await AsyncStorage.removeItem(APP_LOCK_KEY);
}

/**
 * Whether the phone has any screen lock. Without one the app cannot be locked (there is nothing
 * to check), so the switch explains that and a stored lock lets the user in.
 */
export async function phoneHasScreenLock(): Promise<boolean> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    return level !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

export type AuthOutcome = 'ok' | 'cancelled' | 'lockout' | 'no_screen_lock' | 'failed';

let authenticating = false;

/**
 * True while the system prompt is up. Android may pause the app for the PIN screen: the gate
 * ignores that background trip so the prompt never locks the app behind itself.
 */
export function isAuthenticating(): boolean {
  return authenticating;
}

/**
 * Shows the phone's prompt: fingerprint or face where the phone has them (class 2 or 3), and the
 * phone's PIN, pattern or password always as the way around them.
 */
export async function authenticate(promptMessage: string): Promise<AuthOutcome> {
  if (authenticating) return 'cancelled';
  authenticating = true;
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      disableDeviceFallback: false,
      biometricsSecurityLevel: 'weak',
      requireConfirmation: false,
    });
    if (result.success) return 'ok';
    switch (result.error) {
      case 'user_cancel':
      case 'system_cancel':
      case 'app_cancel':
      case 'user_fallback':
        return 'cancelled';
      case 'lockout':
        return 'lockout';
      case 'not_enrolled':
      case 'passcode_not_set':
        return 'no_screen_lock';
      default:
        return 'failed';
    }
  } catch {
    return 'failed';
  } finally {
    authenticating = false;
  }
}
