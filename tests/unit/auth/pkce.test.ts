import { createHash, webcrypto } from 'node:crypto';

/**
 * T027 / ADR-021 — PKCE must use S256 with a securely random verifier, and must fail closed.
 *
 * Runs the real auth library against a placeholder project URL with in-memory storage. Building
 * the OAuth URL is local, so nothing reaches a network (`fetch` is replaced and asserted unused).
 * Nothing here prints a verifier, code or token.
 */

const PLACEHOLDER_URL = 'https://pkce-test.invalid';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** `expo-crypto` backed by Node, standing in for the native module. */
function nativeCrypto() {
  return {
    getRandomValues: jest.fn(<T extends ArrayBufferView>(array: T) =>
      webcrypto.getRandomValues(array as unknown as Uint8Array) && array,
    ),
    digest: jest.fn((algorithm: string, data: BufferSource) => webcrypto.subtle.digest(algorithm, data)),
  };
}

/**
 * Loads the real client module in a fresh registry, with `expo-crypto` replaced. Session storage
 * is the plain in-memory AsyncStorage here so the verifier can be read back; its encryption is
 * covered by secureSessionStorage.test.ts.
 */
function loadClient(expoCrypto: object) {
  jest.resetModules();
  jest.doMock('expo-crypto', () => expoCrypto);
  jest.doMock('@/services/auth/secureSessionStorage', () => ({
    secureSessionStorage: jest.requireMock('@react-native-async-storage/async-storage'),
  }));
  const { supabase } = jest.requireActual<typeof import('@/services/auth/supabaseClient')>(
    '@/services/auth/supabaseClient',
  );
  // The in-memory mock is a CommonJS module: the storage object is the module itself.
  const storage = jest.requireMock<
    (typeof import('@react-native-async-storage/async-storage'))['default']
  >('@react-native-async-storage/async-storage');
  return { supabase, storage };
}

async function startGoogleFlow(expoCrypto: object) {
  const { supabase, storage } = loadClient(expoCrypto);
  await supabase.auth.initialize();
  await supabase.auth.stopAutoRefresh();

  const mathRandom = jest.spyOn(Math, 'random');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: 'nuqta://callback', skipBrowserRedirect: true },
  });
  const mathRandomCalls = mathRandom.mock.calls.length;
  mathRandom.mockRestore();

  expect(error).toBeNull();
  const url = new URL(data.url!);
  const verifierKey = (await storage.getAllKeys()).find((key) => key.endsWith('-auth-token-code-verifier'));
  const verifier = JSON.parse((await storage.getItem(verifierKey!))!) as string;
  return { url, verifier, mathRandomCalls };
}

function setGlobalCrypto(value: unknown) {
  Object.defineProperty(globalThis, 'crypto', { value, configurable: true, writable: true });
}

const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
const originalFetch = globalThis.fetch;
const fetchMock = jest.fn(() => Promise.reject(new Error('network access is not allowed in this test')));

beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = PLACEHOLDER_URL;
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'placeholder-anon-key';
  fetchMock.mockClear();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  if (originalCrypto) {
    Object.defineProperty(globalThis, 'crypto', originalCrypto);
  } else {
    delete (globalThis as { crypto?: unknown }).crypto;
  }
  globalThis.fetch = originalFetch;
  jest.dontMock('expo-crypto');
  jest.dontMock('@/services/auth/secureSessionStorage');
  jest.dontMock('@/services/auth/supabaseClient');
  jest.dontMock('expo-web-browser');
});

describe('PKCE with the expo-crypto adapter (runtime has no global crypto)', () => {
  it('declares S256, and the challenge is the SHA-256 of the stored verifier', async () => {
    setGlobalCrypto(undefined);
    const expoCrypto = nativeCrypto();

    const { url, verifier } = await startGoogleFlow(expoCrypto);

    expect(url.origin).toBe(PLACEHOLDER_URL);
    expect(url.searchParams.get('redirect_to')).toBe('nuqta://callback');
    expect(url.searchParams.get('code_challenge_method')).toBe('s256');

    const expectedChallenge = createHash('sha256').update(verifier).digest('base64url');
    const challenge = url.searchParams.get('code_challenge');
    expect(challenge).toBe(expectedChallenge);
    expect(challenge).not.toBe(verifier);
    expect(expoCrypto.digest).toHaveBeenCalledWith('SHA-256', expect.anything());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('builds the verifier from getRandomValues, never from Math.random', async () => {
    setGlobalCrypto(undefined);
    const expoCrypto = nativeCrypto();

    const first = await startGoogleFlow(expoCrypto);
    const second = await startGoogleFlow(expoCrypto);

    expect(expoCrypto.getRandomValues).toHaveBeenCalled();
    expect(first.mathRandomCalls).toBe(0);
    expect(second.mathRandomCalls).toBe(0);
    // 56 random 32-bit values, two hex digits each.
    expect(first.verifier).toMatch(/^[0-9a-f]{112}$/);
    expect(second.verifier).not.toBe(first.verifier);
  });

  it('fills only what is missing when the runtime has getRandomValues but no subtle', async () => {
    setGlobalCrypto({ getRandomValues: <T extends ArrayBufferView>(array: T) => webcrypto.getRandomValues(array as never) && array });
    const expoCrypto = nativeCrypto();

    const { url } = await startGoogleFlow(expoCrypto);

    expect(url.searchParams.get('code_challenge_method')).toBe('s256');
    expect(expoCrypto.getRandomValues).not.toHaveBeenCalled();
    expect(expoCrypto.digest).toHaveBeenCalled();
  });
});

describe('PKCE on a runtime that already has WebCrypto', () => {
  it('keeps the runtime implementation and still declares S256', async () => {
    const expoCrypto = nativeCrypto();

    const { url, verifier } = await startGoogleFlow(expoCrypto);

    expect(url.searchParams.get('code_challenge_method')).toBe('s256');
    expect(url.searchParams.get('code_challenge')).toBe(
      createHash('sha256').update(verifier).digest('base64url'),
    );
    expect(expoCrypto.getRandomValues).not.toHaveBeenCalled();
    expect(expoCrypto.digest).not.toHaveBeenCalled();
  });
});

describe('fail closed', () => {
  it.each([
    ['no crypto at all', undefined, {}],
    ['no digest', undefined, { getRandomValues: () => undefined }],
    ['no secure random source', undefined, { digest: () => undefined }],
    ['runtime crypto without subtle, adapter without digest', { getRandomValues: () => undefined }, {}],
  ])('client creation fails: %s', (_name, runtimeCrypto, expoCrypto) => {
    setGlobalCrypto(runtimeCrypto);

    expect(() => loadClient(expoCrypto)).toThrow('Secure PKCE (S256) is unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['plain', null])(
    'signInWithGoogle does not open the browser when the URL declares %s',
    async (method) => {
      const authorizeUrl = new URL(`${PLACEHOLDER_URL}/auth/v1/authorize?provider=google&code_challenge=abc`);
      if (method) {
        authorizeUrl.searchParams.set('code_challenge_method', method);
      }
      const openAuthSessionAsync = jest.fn();
      const exchangeCodeForSession = jest.fn();

      jest.resetModules();
      jest.doMock('expo-web-browser', () => ({ openAuthSessionAsync }));
      jest.doMock('@/services/auth/supabaseClient', () => ({
        supabase: {
          auth: {
            signInWithOAuth: jest.fn().mockResolvedValue({ data: { url: authorizeUrl.toString() }, error: null }),
            exchangeCodeForSession,
          },
          from: jest.fn(),
        },
      }));
      const { signInWithGoogle } = jest.requireActual<
        typeof import('@/services/auth/authRepository')
      >('@/services/auth/authRepository');

      await expect(signInWithGoogle()).rejects.toMatchObject({ category: 'server_error' });
      expect(openAuthSessionAsync).not.toHaveBeenCalled();
      expect(exchangeCodeForSession).not.toHaveBeenCalled();
    },
  );
});
