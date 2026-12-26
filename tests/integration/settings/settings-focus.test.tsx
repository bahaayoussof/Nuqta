// Phone test on 6ea55f2 (Dec 25): Settings crashed with "Maximum update depth exceeded". Its focus
// effect listed the export's refresh, which was a new function on every render, so the effect ran
// again after each render it caused. The other Settings tests keep focus effects in a list and
// never run them again, so they could not see it; here useFocusEffect behaves as expo-router's
// does on a focused screen: it runs again whenever its callback changes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import SettingsScreen from '@/app/(app)/(tabs)/settings';
import '@/i18n';

import { resetSecureStoreMock } from '../../mocks/secureStore';

let mockFocusRuns = 0;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), navigate: jest.fn() }),
  useFocusEffect: (effect: () => void | (() => void)) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      mockFocusRuns += 1;
      // A runaway loop ends the test instead of hanging it.
      if (mockFocusRuns > 50) throw new Error('focus effect keeps running');
      return effect();
    }, [effect]);
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: jest.requireActual('../../../app.json').expo.version } },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let tree: ReactTestRenderer | undefined;
beforeEach(async () => {
  await AsyncStorage.clear();
  resetSecureStoreMock();
  await AsyncStorage.setItem('nuqta.language', 'ar');
  mockFocusRuns = 0;
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  tree = undefined;
});

test('Settings runs its focus effect a few times while it loads, then stops', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  await act(async () => {
    tree = create(
      <QueryClientProvider client={qc}>
        <SettingsScreen />
      </QueryClientProvider>,
    );
  });
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  const settled = mockFocusRuns;
  // Only the callback's real inputs (the Google link once it loads) may run it again.
  expect(settled).toBeLessThanOrEqual(3);
  for (let i = 0; i < 10; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
  expect(mockFocusRuns).toBe(settled);
  qc.clear();
});
