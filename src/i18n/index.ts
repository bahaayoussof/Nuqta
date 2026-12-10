import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import authAr from './locales/ar/auth.json';
import commonAr from './locales/ar/common.json';
import homeAr from './locales/ar/home.json';
import occasionsAr from './locales/ar/occasions.json';
import personsAr from './locales/ar/persons.json';
import settingsAr from './locales/ar/settings.json';
import syncAr from './locales/ar/sync.json';
import transactionsAr from './locales/ar/transactions.json';
import authEn from './locales/en/auth.json';
import commonEn from './locales/en/common.json';
import homeEn from './locales/en/home.json';
import occasionsEn from './locales/en/occasions.json';
import personsEn from './locales/en/persons.json';
import settingsEn from './locales/en/settings.json';
import syncEn from './locales/en/sync.json';
import transactionsEn from './locales/en/transactions.json';

// Arabic-first per Constitution Principle VI / specs/product.md — 'ar' is the default language,
// not a fallback. Not itself a numbered task: minimal plumbing required for the auth namespace
// (T017) and every i18next-keyed screen task to actually render.
/** The app language, fixed at startup (no in-app language switcher yet). */
export const appLanguage: 'ar' | 'en' = 'ar';

void i18n.use(initReactI18next).init({
  lng: appLanguage,
  fallbackLng: 'en',
  ns: ['auth', 'common', 'persons', 'occasions', 'sync', 'transactions', 'home', 'settings'],
  defaultNS: 'auth',
  resources: {
    ar: {
      auth: authAr,
      common: commonAr,
      persons: personsAr,
      occasions: occasionsAr,
      sync: syncAr,
      transactions: transactionsAr,
      home: homeAr,
      settings: settingsAr,
    },
    en: {
      auth: authEn,
      common: commonEn,
      persons: personsEn,
      occasions: occasionsEn,
      sync: syncEn,
      transactions: transactionsEn,
      home: homeEn,
      settings: settingsEn,
    },
  },
  interpolation: { escapeValue: false },
});

export default i18n;
