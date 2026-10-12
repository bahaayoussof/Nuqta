import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import authAr from './locales/ar/auth.json';
import authEn from './locales/en/auth.json';

// Arabic-first per Constitution Principle VI / specs/product.md — 'ar' is the default language,
// not a fallback. Not itself a numbered task: minimal plumbing required for the auth namespace
// (T017) and every i18next-keyed screen task to actually render.
void i18n.use(initReactI18next).init({
  lng: 'ar',
  fallbackLng: 'en',
  ns: ['auth'],
  defaultNS: 'auth',
  resources: {
    ar: { auth: authAr },
    en: { auth: authEn },
  },
  interpolation: { escapeValue: false },
});

export default i18n;
