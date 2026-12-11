import type { AppStateStatus } from 'react-native';

/**
 * The auth library's refresh timer runs only while the app is in front (Supabase's React Native
 * guide): outside a browser the library cannot see the app's state itself.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const originalFetch = globalThis.fetch;

beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://auto-refresh-test.invalid';
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'placeholder-anon-key';
  globalThis.fetch = jest.fn(() =>
    Promise.reject(new Error('network access is not allowed in this test')),
  ) as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  jest.restoreAllMocks();
});

it('starts the refresh timer when the app becomes active and stops it otherwise', async () => {
  let onChange!: (state: AppStateStatus) => void;
  let supabase!: (typeof import('@/services/auth/supabaseClient'))['supabase'];
  jest.isolateModules(() => {
    const { AppState } = jest.requireActual<typeof import('react-native')>('react-native');
    jest.spyOn(AppState, 'addEventListener').mockImplementation((type, listener) => {
      if (type === 'change') onChange = listener as (state: AppStateStatus) => void;
      return { remove: jest.fn() };
    });
    ({ supabase } = jest.requireActual<typeof import('@/services/auth/supabaseClient')>(
      '@/services/auth/supabaseClient',
    ));
  });
  await supabase.auth.initialize();
  await supabase.auth.stopAutoRefresh();
  const start = jest.spyOn(supabase.auth, 'startAutoRefresh').mockResolvedValue();
  const stop = jest.spyOn(supabase.auth, 'stopAutoRefresh').mockResolvedValue();

  onChange('background');
  expect(stop).toHaveBeenCalledTimes(1);
  expect(start).not.toHaveBeenCalled();

  onChange('active');
  expect(start).toHaveBeenCalledTimes(1);

  onChange('inactive');
  expect(stop).toHaveBeenCalledTimes(2);
});
