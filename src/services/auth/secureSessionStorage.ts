import { requireOptionalNativeModule } from 'expo-modules-core';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AESEncryptionKey,
  AESKeySize,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from 'expo-crypto';

/**
 * Auth session storage, encrypted at rest (security audit 2026-12-10).
 *
 * The session (access and refresh tokens, user metadata) and the PKCE code verifier used to sit in
 * AsyncStorage as plain JSON. Now each value is sealed with AES-256-GCM before it reaches
 * AsyncStorage, and the key lives in SecureStore (Android Keystore). A session JSON can be larger
 * than SecureStore's per-value limit, which is why only the small key goes there.
 *
 * Existing installs: a value without the prefix below is a session written before this change. It
 * is returned as is and written back sealed, so nobody is signed out by the upgrade.
 *
 * A sealed value that cannot be opened (the key is gone, or the data is damaged) is removed and
 * reads as "no session": the user signs in again, nothing else is lost.
 */

export const SESSION_KEY_NAME = 'nuqta.session-key.v1';
export const SEALED_PREFIX = 'enc:v1:';

let keyPromise: Promise<AESEncryptionKey> | null = null;

function loadSecureStore(): typeof import('expo-secure-store') | null {
  // Allow older dev builds without the native ExpoSecureStore module to run.
  if (__DEV__ && process.env.NODE_ENV !== 'test' && !requireOptionalNativeModule('ExpoSecureStore')) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-secure-store') as typeof import('expo-secure-store');
}

/** The device's session key, created on first use. One lookup per app run. */
function sessionKey(): Promise<AESEncryptionKey> {
  keyPromise ??= (async () => {
    const SecureStore = loadSecureStore();
    if (!SecureStore) throw new Error('ExpoSecureStore native module unavailable');
    const stored = await SecureStore.getItemAsync(SESSION_KEY_NAME);
    if (stored) return AESEncryptionKey.import(stored, 'base64');
    const key = await AESEncryptionKey.generate(AESKeySize.AES256);
    await SecureStore.setItemAsync(SESSION_KEY_NAME, await key.encoded('base64'));
    return key;
  })().catch((error: unknown) => {
    keyPromise = null; // a failed lookup is retried next time instead of being cached
    throw error;
  });
  return keyPromise;
}

/** UTF-8 bytes → string. Hermes may lack `TextDecoder`; the input is our own sealed output. */
export function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i++];
    let cp: number;
    if (b < 0x80) cp = b;
    else if (b < 0xe0) cp = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    else if (b < 0xf0) cp = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    else {
      cp =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    }
    out += String.fromCodePoint(cp);
  }
  return out;
}

async function seal(value: string): Promise<string> {
  const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await sessionKey());
  return SEALED_PREFIX + (await sealed.combined('base64'));
}

async function open(stored: string, key: AESEncryptionKey): Promise<string> {
  const sealed = AESSealedData.fromCombined(stored.slice(SEALED_PREFIX.length));
  return utf8Decode(await aesDecryptAsync(sealed, key, { output: 'bytes' }));
}

// One queue for every call, so a read never sees an older value than a write queued before it
// and two writes of the same item land in the order they were made.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

async function readItem(name: string): Promise<string | null> {
  const stored = await AsyncStorage.getItem(name);
  if (stored === null) return null;
  if (!stored.startsWith(SEALED_PREFIX)) {
    if (!loadSecureStore()) return stored;
    // Written before this change. If sealing fails now, the next read tries again.
    try {
      await AsyncStorage.setItem(name, await seal(stored));
    } catch {
      // keep the plain value rather than sign the user out
    }
    return stored;
  }
  if (!loadSecureStore()) return null;
  // A key that cannot be read right now (Keystore busy, device locked) is an error, not a reason
  // to drop the session: only a value the key cannot open is removed.
  const key = await sessionKey();
  try {
    return await open(stored, key);
  } catch {
    await AsyncStorage.removeItem(name);
    return null;
  }
}

/** The `auth.storage` adapter for supabase-js. */
export const secureSessionStorage = {
  getItem: (name: string) => serial(() => readItem(name)),
  setItem: (name: string, value: string) =>
    serial(async () =>
      AsyncStorage.setItem(name, loadSecureStore() ? await seal(value) : value),
    ),
  removeItem: (name: string) => serial(() => AsyncStorage.removeItem(name)),
};

/** Tests only: forget the cached key so the next call reads SecureStore again. */
export function resetSessionKeyCacheForTests(): void {
  keyPromise = null;
}
