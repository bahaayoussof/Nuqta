import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create } from 'react-test-renderer';

import { LANGUAGE_KEY } from '@/features/settings/language';
import { PreferencesGate } from '@/features/settings/PreferencesGate';
import i18n from '@/i18n';

/** 011 T008 / FR-018: nothing renders until the stored language is applied. */

/**
 * TanStack Query hands a finished query to its subscribers on a `setTimeout(0)`, while an awaited
 * `act` only waits one `setImmediate` before it returns. Which of the two runs first depends on the
 * event loop's phase, so a single `act` sometimes returned before the gate re-rendered. This lets
 * timers run inside `act` until the condition holds.
 */
async function waitUntil(done: () => boolean, timeoutMs = 2_000) {
  const start = Date.now();
  while (!done() && Date.now() - start < timeoutMs) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

describe('PreferencesGate (011)', () => {
  afterEach(async () => {
    await act(async () => {
      await i18n.changeLanguage('ar');
    });
    jest.restoreAllMocks();
  });

  it('renders nothing while the language read is pending, then renders in the stored language', async () => {
    let release!: () => void;
    jest.spyOn(AsyncStorage, 'getItem').mockImplementation(async (key: string) => {
      if (key !== LANGUAGE_KEY) return null;
      await new Promise<void>((resolve) => (release = resolve));
      return 'en';
    });

    const seen: string[] = [];
    function Child() {
      seen.push(i18n.language);
      return null;
    }
    const client = new QueryClient();
    let root!: ReturnType<typeof create>;
    await act(async () => {
      root = create(
        <QueryClientProvider client={client}>
          <PreferencesGate>
            <Child />
          </PreferencesGate>
        </QueryClientProvider>,
      );
    });
    expect(seen).toEqual([]);

    await act(async () => {
      release();
    });
    await waitUntil(() => seen.length > 0);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0]).toBe('en');
    act(() => root.unmount());
  });
});
