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
 * Leaving the app for less than this keeps it open, so picking a support photo, Google's consent
 * or a quick look at another app does not ask again. Longer away, or a fresh start, locks it.
 */
export const RELOCK_AFTER_MS = 30_000;

/** Missing or unreadable → off. */
export async function loadAppLock(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(APP_LOCK_KEY)) === 'on';
  } catch {
    return false;
  }
}

export async function saveAppLock(on: boolean): Promise<void> {
  if (on) await AsyncStorage.setItem(APP_LOCK_KEY, 'on');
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
