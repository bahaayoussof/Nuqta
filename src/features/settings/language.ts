import AsyncStorage from '@react-native-async-storage/async-storage';

import i18n from '@/i18n';

/**
 * App language on this phone only (011). Two values, stored in AsyncStorage, applied app-wide
 * through `i18n.changeLanguage` (no restart, no I18nManager). Not stored on the account.
 */
export type AppLanguage = 'ar' | 'en';

export const LANGUAGE_KEY = 'nuqta.language';

/** 'ar' / 'en' → that language; anything else (missing, unknown, the removed auto value) → unset. */
export function parseLanguage(raw: string | null): AppLanguage | null {
  return raw === 'ar' || raw === 'en' ? raw : null;
}

/** First launch only: phone language 'ar' → Arabic, 'en' → English, anything else → Arabic. */
export function phoneLanguage(): AppLanguage {
  const locale = new Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().split(/[-_]/)[0] === 'en' ? 'en' : 'ar';
}

async function apply(language: AppLanguage) {
  if (i18n.language !== language) await i18n.changeLanguage(language);
}

/**
 * Reads and applies the stored language. Never rejects. Unset or unreadable → resolved from the
 * phone once and saved straight away, so from then on it is an explicit choice, never re-resolved.
 */
export async function loadLanguage(): Promise<AppLanguage> {
  let stored: AppLanguage | null = null;
  try {
    stored = parseLanguage(await AsyncStorage.getItem(LANGUAGE_KEY));
  } catch {
    // Unreadable → treat as unset.
  }
  if (stored) {
    await apply(stored);
    return stored;
  }
  const resolved = phoneLanguage();
  await saveLanguage(resolved);
  return resolved;
}

/**
 * Writes, reads back (one rewrite on mismatch), then switches: the stored choice is settled before
 * the screen changes. Callers serialise saves (mutation scope) so taps land in order. A failed save
 * is logged in dev only, never thrown; the language still switches.
 */
export async function saveLanguage(language: AppLanguage): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, language);
    if ((await AsyncStorage.getItem(LANGUAGE_KEY)) !== language) {
      await AsyncStorage.setItem(LANGUAGE_KEY, language);
      if (__DEV__ && (await AsyncStorage.getItem(LANGUAGE_KEY)) !== language) {
        console.warn('saveLanguage: stored language did not read back', language);
      }
    }
  } catch (error) {
    if (__DEV__) console.warn('saveLanguage failed', error);
  }
  await apply(language);
}
