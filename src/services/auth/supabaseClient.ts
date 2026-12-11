import { createClient } from '@supabase/supabase-js';
import * as ExpoCrypto from 'expo-crypto';
import { AppState } from 'react-native';

import { fetchWithTimeout } from './fetchWithTimeout';
import { secureSessionStorage } from './secureSessionStorage';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY — see .env.example.',
  );
}

interface PkceCrypto {
  getRandomValues?: unknown;
  subtle?: { digest?: unknown };
}

/**
 * ADR-021. The auth library picks the PKCE method from what the runtime offers and cannot be
 * told to force it: without `crypto.getRandomValues` it builds the verifier from `Math.random()`,
 * and without `crypto.subtle.digest` it sends a `plain` challenge. This supplies those two
 * functions from `expo-crypto` where the runtime lacks them, then fails closed if S256 still
 * cannot be produced.
 *
 * This is a partial adapter, not a WebCrypto implementation: `crypto.subtle` gets `digest` only.
 * Do not use any other `crypto.subtle` API (e.g. `supabase.auth.getClaims()`) on top of it.
 */
function ensurePkceCrypto(): void {
  const scope = globalThis as { crypto?: PkceCrypto };
  const webCrypto: PkceCrypto = scope.crypto ?? {};

  try {
    webCrypto.getRandomValues ??= ExpoCrypto.getRandomValues;
    webCrypto.subtle ??= { digest: ExpoCrypto.digest };
    scope.crypto ??= webCrypto;
  } catch {
    // A read-only host object: the check below decides.
  }

  if (
    typeof scope.crypto?.getRandomValues !== 'function' ||
    typeof scope.crypto.subtle?.digest !== 'function' ||
    typeof TextEncoder === 'undefined'
  ) {
    throw new Error('Secure PKCE (S256) is unavailable in this runtime — see ADR-021.');
  }
}

ensurePkceCrypto();

// Narrowed once here so the factory below needs no non-null assertions.
const url: string = supabaseUrl;
const anonKey: string = supabaseAnonKey;

// Session persistence per research.md §Session persistence and validity checks, sealed with a
// SecureStore-held key before it reaches AsyncStorage (secureSessionStorage.ts). `flowType: 'pkce'`
// is client-wide (research.md §Google sign-in): OAuth and email links return a code, which the
// repository exchanges itself — hence `detectSessionInUrl: false`.
export const supabase = createClient(url, anonKey, {
  auth: {
    storage: secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
  global: { fetch: fetchWithTimeout },
});

// Outside a browser the auth library can't tell whether the app is in front, so its refresh timer
// (a check every 30 s) would run all the time. As Supabase's React Native guide advises, it runs
// only while the app is active. A token that expired meanwhile is refreshed by the next
// `getSession()` (the sync engine calls it before every send) or by the timer once it restarts.
AppState.addEventListener('change', (state) => {
  if (state === 'active') void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});

/**
 * 012 password change: a throwaway client that checks the current password by signing in with it,
 * without touching the signed-in session. It stores nothing (memory only), never refreshes and
 * has its own storage key, so the app's session, its listeners and sync never see it. Only
 * `authRepository` calls it, and it revokes the throwaway session straight after the check.
 */
export function createPasswordCheckClient() {
  return createClient(url, anonKey, {
    auth: {
      storageKey: 'nuqta-password-check',
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: { fetch: fetchWithTimeout },
  });
}

export default supabase;
