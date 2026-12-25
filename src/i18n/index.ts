import i18n, { type BackendModule, type ResourceKey } from 'i18next';
import { initReactI18next } from 'react-i18next';

// Arabic-first per Constitution Principle VI / specs/product.md — 'ar' is the default language,
// not a fallback. Not itself a numbered task: minimal plumbing required for every i18next-keyed screen task to actually render. The live language is
// `i18n.language` (011).

const NAMESPACES = [
  'backup',
  'common',
  'persons',
  'occasions',
  'transactions',
  'home',
  'settings',
  'changelog',
] as const;

type Namespace = (typeof NAMESPACES)[number];

// Each language's copy is required only when that language is first used: app open evaluates
// one language's JSON, not both. Metro needs literal paths, so every file is listed.
const LOCALES: Record<'ar' | 'en', Record<Namespace, () => ResourceKey>> = {
  ar: {
    backup: () => require('./locales/ar/backup.json'),
    common: () => require('./locales/ar/common.json'),
    persons: () => require('./locales/ar/persons.json'),
    occasions: () => require('./locales/ar/occasions.json'),
    transactions: () => require('./locales/ar/transactions.json'),
    home: () => require('./locales/ar/home.json'),
    settings: () => require('./locales/ar/settings.json'),
    changelog: () => require('./locales/ar/changelog.json'),
  },
  en: {
    backup: () => require('./locales/en/backup.json'),
    common: () => require('./locales/en/common.json'),
    persons: () => require('./locales/en/persons.json'),
    occasions: () => require('./locales/en/occasions.json'),
    transactions: () => require('./locales/en/transactions.json'),
    home: () => require('./locales/en/home.json'),
    settings: () => require('./locales/en/settings.json'),
    changelog: () => require('./locales/en/changelog.json'),
  },
};

/**
 * Serves bundled copy on demand. `read` answers synchronously, so `init` and every
 * `changeLanguage` (the settings switch, tests) find the language loaded before they return, as
 * with inline resources.
 */
const bundledLocales: BackendModule = {
  type: 'backend',
  init: () => undefined,
  read: (language, namespace, callback) => {
    const load = LOCALES[language as 'ar' | 'en']?.[namespace as Namespace];
    if (load) callback(null, load());
    else callback(new Error(`[i18n] no bundled copy for ${language}:${namespace}`), false);
  },
};

void i18n
  .use(bundledLocales)
  .use(initReactI18next)
  .init({
    // Synchronous initial value; the root gate applies the stored choice before the first screen
    // draws (011 research R4). A re-run of this module (dev Fast Refresh after a locale edit) keeps
    // the applied language: the gate's cached query would not apply the stored one again.
    lng: i18n.isInitialized ? i18n.language : 'ar',
    // 011 FR-021: no silent fallback to the other language. A missing key is caught by
    // tests/unit/i18n/completeness.test.ts and logged in dev.
    fallbackLng: false,
    // Only the two bundled languages; no `ar-EG`-style lookups that would read nothing.
    supportedLngs: ['ar', 'en'],
    load: 'languageOnly',
    // Resources come from the synchronous backend, so the module is ready once `init` returns.
    initAsync: false,
    saveMissing: __DEV__,
    missingKeyHandler: (lngs, ns, key) => {
      console.error(`[i18n] missing ${lngs.join(',')}:${ns}:${key}`);
    },
    ns: [...NAMESPACES],
    defaultNS: 'common',
    interpolation: { escapeValue: false },
  });

// The other language follows once the app is idle, off the start-up path, so a lookup in it
// (`t(key, { lng })`, `exists`) works for the rest of the session as it did with both inline.
// React Native always has requestIdleCallback. Without it (Jest) the load runs right away, so no
// timer outlives a test file and requires copy after its environment is torn down.
const whenIdle: (run: () => void) => void =
  typeof requestIdleCallback === 'function' ? (run) => requestIdleCallback(run) : (run) => run();
whenIdle(() => void i18n.loadLanguages(['ar', 'en']));

export default i18n;
