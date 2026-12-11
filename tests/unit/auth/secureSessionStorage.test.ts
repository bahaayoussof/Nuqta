import { createCipheriv, randomBytes } from 'node:crypto';

import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  resetSessionKeyCacheForTests,
  SEALED_PREFIX,
  secureSessionStorage,
  SESSION_KEY_NAME,
  utf8Decode,
} from '@/services/auth/secureSessionStorage';

/**
 * Security audit 2026-12-10: the auth session is sealed with AES-256-GCM before it reaches
 * AsyncStorage, with the key in SecureStore. `expo-crypto`'s AES module and `expo-secure-store`
 * are native, so both are stood in for by Node's crypto and an in-memory map.
 */

jest.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: jest.fn(async (name: string) => items.get(name) ?? null),
    setItemAsync: jest.fn(async (name: string, value: string) => {
      items.set(name, value);
    }),
  };
});

const mockSecureStore = jest.requireMock<{
  items: Map<string, string>;
  getItemAsync: jest.Mock;
  setItemAsync: jest.Mock;
}>('expo-secure-store');
const mockSecureItems = mockSecureStore.items;

jest.mock('expo-crypto', () => {
  const crypto = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  const IV = 12;
  const TAG = 16;

  class AESEncryptionKey {
    raw: Buffer;
    constructor(keyBytes: Buffer) {
      this.raw = keyBytes;
    }
    static async generate() {
      return new AESEncryptionKey(crypto.randomBytes(32));
    }
    static async import(value: string, encoding: 'base64') {
      return new AESEncryptionKey(Buffer.from(value, encoding));
    }
    async encoded(encoding: 'base64') {
      return this.raw.toString(encoding);
    }
  }

  class AESSealedData {
    bytes: Buffer;
    constructor(combinedBytes: Buffer) {
      this.bytes = combinedBytes;
    }
    static fromCombined(combined: string) {
      return new AESSealedData(Buffer.from(combined, 'base64'));
    }
    async combined(encoding: 'base64') {
      return this.bytes.toString(encoding);
    }
  }

  return {
    AESKeySize: { AES128: 128, AES192: 192, AES256: 256 },
    AESEncryptionKey,
    AESSealedData,
    aesEncryptAsync: async (plaintext: Uint8Array, key: AESEncryptionKey) => {
      const iv = crypto.randomBytes(IV);
      const cipher = crypto.createCipheriv('aes-256-gcm', key.raw, iv);
      const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
      return new AESSealedData(Buffer.concat([iv, body, cipher.getAuthTag()]));
    },
    aesDecryptAsync: async (sealed: AESSealedData, key: AESEncryptionKey) => {
      const { bytes } = sealed;
      const decipher = crypto.createDecipheriv('aes-256-gcm', key.raw, bytes.subarray(0, IV));
      decipher.setAuthTag(bytes.subarray(bytes.length - TAG));
      return new Uint8Array(
        Buffer.concat([decipher.update(bytes.subarray(IV, bytes.length - TAG)), decipher.final()]),
      );
    },
  };
});

const ITEM = 'sb-test-auth-token';
const SESSION = JSON.stringify({
  access_token: 'access-token-value',
  refresh_token: 'refresh-token-value',
  user: { user_metadata: { display_name: 'زكي' } },
});

beforeEach(async () => {
  mockSecureItems.clear();
  mockSecureStore.getItemAsync.mockClear();
  mockSecureStore.setItemAsync.mockClear();
  resetSessionKeyCacheForTests();
  await AsyncStorage.clear();
});

describe('secureSessionStorage', () => {
  it('stores the session sealed and reads it back, Arabic text included', async () => {
    await secureSessionStorage.setItem(ITEM, SESSION);

    const stored = (await AsyncStorage.getItem(ITEM))!;
    expect(stored.startsWith(SEALED_PREFIX)).toBe(true);
    expect(stored).not.toContain('refresh-token-value');
    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION);
  });

  it('keeps only the key in SecureStore and reuses it after a restart', async () => {
    await secureSessionStorage.setItem(ITEM, SESSION);
    expect([...mockSecureItems.keys()]).toEqual([SESSION_KEY_NAME]);
    expect(mockSecureItems.get(SESSION_KEY_NAME)).not.toContain('refresh-token-value');

    resetSessionKeyCacheForTests(); // next app run
    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION);
    expect(mockSecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  });

  it('uses a fresh nonce for every write', async () => {
    await secureSessionStorage.setItem(ITEM, SESSION);
    const first = await AsyncStorage.getItem(ITEM);
    await secureSessionStorage.setItem(ITEM, SESSION);
    expect(await AsyncStorage.getItem(ITEM)).not.toBe(first);
  });

  it('keeps a session written before the upgrade and rewrites it sealed', async () => {
    await AsyncStorage.setItem(ITEM, SESSION); // plain JSON, as older versions stored it

    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION);
    const stored = (await AsyncStorage.getItem(ITEM))!;
    expect(stored.startsWith(SEALED_PREFIX)).toBe(true);
    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION);
  });

  it('keeps the plain value when it cannot be sealed yet', async () => {
    await AsyncStorage.setItem(ITEM, SESSION);
    mockSecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore unavailable'));

    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION);
    expect(await AsyncStorage.getItem(ITEM)).toBe(SESSION);
  });

  it('drops a sealed value the key cannot open and reads as signed out', async () => {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', randomBytes(32), iv);
    const body = Buffer.concat([cipher.update(SESSION), cipher.final(), cipher.getAuthTag()]);
    await AsyncStorage.setItem(ITEM, SEALED_PREFIX + Buffer.concat([iv, body]).toString('base64'));

    expect(await secureSessionStorage.getItem(ITEM)).toBeNull();
    expect(await AsyncStorage.getItem(ITEM)).toBeNull();
  });

  it('does not drop the session when the key cannot be read right now', async () => {
    await secureSessionStorage.setItem(ITEM, SESSION);
    const stored = await AsyncStorage.getItem(ITEM);
    resetSessionKeyCacheForTests();
    mockSecureStore.getItemAsync.mockRejectedValueOnce(new Error('keystore unavailable'));

    await expect(secureSessionStorage.getItem(ITEM)).rejects.toThrow('keystore unavailable');
    expect(await AsyncStorage.getItem(ITEM)).toBe(stored);
    expect(await secureSessionStorage.getItem(ITEM)).toBe(SESSION); // the next read works
  });

  it('reads back what was written just before, without awaiting in between', async () => {
    const write = secureSessionStorage.setItem(ITEM, SESSION);
    const read = secureSessionStorage.getItem(ITEM);
    await write;
    expect(await read).toBe(SESSION);
  });

  it('removes the item', async () => {
    await secureSessionStorage.setItem(ITEM, SESSION);
    await secureSessionStorage.removeItem(ITEM);
    expect(await secureSessionStorage.getItem(ITEM)).toBeNull();
  });
});

describe('utf8Decode without TextDecoder (Hermes)', () => {
  const original = globalThis.TextDecoder;
  afterEach(() => {
    globalThis.TextDecoder = original;
  });

  it('matches TextEncoder for 1- to 4-byte characters', () => {
    const text = 'a ü زكي € 😀';
    const bytes = new TextEncoder().encode(text);
    // @ts-expect-error simulating a runtime without TextDecoder
    delete globalThis.TextDecoder;
    expect(utf8Decode(bytes)).toBe(text);
  });
});
