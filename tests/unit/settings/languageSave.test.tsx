// 011 owner follow-up (2026-12-10): on the phone the stored choice once disagreed with the one
// shown. Saves must be written and read back before the screen switches, and
// quick successive taps must leave storage, the app language and the control on the LAST tap.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create } from 'react-test-renderer';

import { LANGUAGE_KEY, saveLanguage, type AppLanguage } from '@/features/settings/language';
import { languageKey, useSetLanguage } from '@/features/settings/useLanguage';
import i18n from '@/i18n';

const setPhoneLocale = (locale: string) =>
  jest
    .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
    .mockReturnValue({ locale } as Intl.ResolvedDateTimeFormatOptions);

const flush = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });

let qc: QueryClient;
let renderer: ReturnType<typeof create>;
let mutate!: (language: AppLanguage) => void;

function Probe({ onRender }: { onRender: (m: typeof mutate) => void }) {
  onRender(useSetLanguage().mutate);
  return null;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await i18n.changeLanguage('en');
  setPhoneLocale('en-EG');
  // No garbage-collection timers: a finished mutation's 5-minute timer kept Jest from exiting.
  qc = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  await act(async () => {
    renderer = create(
      <QueryClientProvider client={qc}>
        <Probe onRender={(m) => (mutate = m)} />
      </QueryClientProvider>,
    );
  });
});

afterEach(async () => {
  act(() => renderer.unmount());
  jest.restoreAllMocks();
  qc.clear();
  await i18n.changeLanguage('ar');
});

describe('language save (011)', () => {
  test('(a) writes and reads back the choice before switching the language', async () => {
    const spies = {
      'set ar': jest.spyOn(AsyncStorage, 'setItem'),
      get: jest.spyOn(AsyncStorage, 'getItem'),
      'switch ar': jest.spyOn(i18n, 'changeLanguage'),
    };
    Object.values(spies).forEach((spy) => spy.mockClear());
    await saveLanguage('ar');
    const order = Object.entries(spies)
      .flatMap(([name, spy]) => spy.mock.invocationCallOrder.map((n) => [n, name] as const))
      .sort((a, b) => a[0] - b[0])
      .map(([, name]) => name);
    expect(order).toEqual(['set ar', 'get', 'switch ar']);
  });

  test('(b) read-back mismatch → written again; still switches', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear(); // the storage mock's methods are shared jest.fn()s
    jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce('en');
    await saveLanguage('ar');
    expect(setItem.mock.calls).toEqual([
      [LANGUAGE_KEY, 'ar'],
      [LANGUAGE_KEY, 'ar'],
    ]);
    expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe('ar');
    expect(i18n.language).toBe('ar');
  });

  test('(c) two quick taps, the first switch slow: everything ends on the last tap', async () => {
    await i18n.changeLanguage('ar');
    const change = i18n.changeLanguage.bind(i18n);
    jest.spyOn(i18n, 'changeLanguage').mockImplementation(async (lng) => {
      if (lng === 'en') await new Promise((resolve) => setTimeout(resolve, 40));
      return change(lng);
    });
    await act(async () => {
      mutate('en');
      mutate('ar');
    });
    await flush();
    expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe('ar');
    expect(i18n.language).toBe('ar');
    expect(qc.getQueryData(languageKey)).toBe('ar');
  });
});
