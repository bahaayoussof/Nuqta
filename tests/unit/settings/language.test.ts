import AsyncStorage from '@react-native-async-storage/async-storage';

import i18n from '@/i18n';
import {
  LANGUAGE_KEY,
  loadLanguage,
  parseLanguage,
  phoneLanguage,
  saveLanguage,
} from '@/features/settings/language';

/** 011 — app language (two values): parse, first-launch resolution, load, save. */

function setPhoneLocale(locale: string) {
  jest
    .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
    .mockReturnValue({ locale } as Intl.ResolvedDateTimeFormatOptions);
}

describe('language (011)', () => {
  let changeLanguage: jest.SpyInstance;

  beforeEach(async () => {
    await AsyncStorage.clear();
    await i18n.changeLanguage('ar');
    changeLanguage = jest.spyOn(i18n, 'changeLanguage');
    setPhoneLocale('en-EG');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('(a) only ar / en are stored values; anything else is unset', () => {
    for (const raw of [null, '', 'fr', 'AR', 'english', 'auto']) {
      expect(parseLanguage(raw)).toBeNull();
    }
    expect(parseLanguage('ar')).toBe('ar');
    expect(parseLanguage('en')).toBe('en');
  });

  it.each([
    ['ar', 'ar'],
    ['ar-EG', 'ar'],
    ['en-US', 'en'],
    ['en-EG', 'en'],
    ['fr-FR', 'ar'],
    ['de', 'ar'],
  ])('(b) phone %s → %s', (locale, expected) => {
    setPhoneLocale(locale);
    expect(phoneLanguage()).toBe(expected);
  });

  it.each([
    ['ar-EG', 'ar'],
    ['en-US', 'en'],
    ['fr-FR', 'ar'],
  ])('(c) first launch on a %s phone → %s, applied and saved at once', async (locale, expected) => {
    setPhoneLocale(locale);
    await expect(loadLanguage()).resolves.toBe(expected);
    expect(i18n.language).toBe(expected);
    expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe(expected);
  });

  it.each([
    ['ar-EG', 'ar'],
    ['en-US', 'en'],
    ['fr-FR', 'ar'],
  ])(
    '(c2) migration: the removed option\'s stored literal counts as unset → %s phone → %s, saved',
    async (locale, expected) => {
      setPhoneLocale(locale);
      await AsyncStorage.setItem(LANGUAGE_KEY, 'system');
      await expect(loadLanguage()).resolves.toBe(expected);
      expect(i18n.language).toBe(expected);
      expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe(expected);
    },
  );

  it('(d) once saved it is never re-resolved: a later phone change is ignored', async () => {
    setPhoneLocale('en-US');
    await loadLanguage();
    setPhoneLocale('ar-EG');
    await expect(loadLanguage()).resolves.toBe('en');
    expect(i18n.language).toBe('en');
  });

  it('(e) en stored → en, even on an Arabic phone', async () => {
    setPhoneLocale('ar-EG');
    await AsyncStorage.setItem(LANGUAGE_KEY, 'en');
    await expect(loadLanguage()).resolves.toBe('en');
    expect(i18n.language).toBe('en');
  });

  it('(f) any other stored value is unset → re-resolved from the phone and replaced', async () => {
    setPhoneLocale('en-US');
    await AsyncStorage.setItem(LANGUAGE_KEY, 'auto');
    await expect(loadLanguage()).resolves.toBe('en');
    expect(await AsyncStorage.getItem(LANGUAGE_KEY)).toBe('en');
  });

  it('(g) read error → resolved from the phone, no throw', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('boom'));
    await expect(loadLanguage()).resolves.toBe('en');
    expect(i18n.language).toBe('en');
  });

  it('(h) save writes the language before changing it', async () => {
    const setItem = jest.spyOn(AsyncStorage, 'setItem');
    setItem.mockClear();
    await saveLanguage('en');
    expect(changeLanguage).toHaveBeenCalledWith('en');
    expect(setItem).toHaveBeenCalledWith('nuqta.language', 'en');
    expect(setItem.mock.invocationCallOrder[0]).toBeLessThan(
      changeLanguage.mock.invocationCallOrder[0],
    );
  });

  it('(i) write error resolves and the language was still changed', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    await expect(saveLanguage('en')).resolves.toBeUndefined();
    expect(i18n.language).toBe('en');
    warn.mockRestore();
  });

  it('(j) persists across a restart: save then load restores it', async () => {
    await saveLanguage('en');
    await i18n.changeLanguage('ar'); // a fresh launch starts in Arabic (i18n init lng)
    await expect(loadLanguage()).resolves.toBe('en');
    expect(i18n.language).toBe('en');
  });
});
