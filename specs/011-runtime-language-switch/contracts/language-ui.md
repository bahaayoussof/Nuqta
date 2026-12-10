# Contract: Language UI and module interface (011)

## 1. Settings → التفضيلات / Preferences → Language row

Replaces `comingSoonRow('language', 'language')` in `src/app/(app)/(tabs)/settings.tsx`. Same
shape as the Appearance row above it.

| Part | Value |
|---|---|
| Row | `SettingsRow`, icon `language`, label `settings:rows.language` (اللغة / Language), `designSizeText` |
| Trailing | `SegmentedControl<AppLanguage>`, `size="compact"` (inline in the row; no separate screen) |
| Options, in order | `ar` → `settings:language.ar` (العربية); `en` → `settings:language.en` (English). Exactly two; no System / automatic option |
| Selected | the applied language: `i18n.language === 'en' ? 'en' : 'ar'` (never a pending or cached value) |
| On select | `useSetLanguage().mutate(language)`; no toast, no dialog, no navigation |
| Accessibility label | `settings:rows.language` |

Option order follows the layout direction like every `SegmentedControl` (العربية at the start
edge).

Copy (both files; the two language names are the same in ar and en):

| Key | ar | en |
|---|---|---|
| `settings:language.ar` | العربية | العربية |
| `settings:language.en` | English | English |

## 2. `src/features/settings/language.ts`

```ts
export type AppLanguage = 'ar' | 'en';
export const LANGUAGE_KEY = 'nuqta.language';
export function parseLanguage(raw: string | null): AppLanguage | null;   // anything but 'ar'/'en' → null (unset)
export function phoneLanguage(): AppLanguage;                            // first launch only: en → 'en', else 'ar'
export async function loadLanguage(): Promise<AppLanguage>;              // stored → apply; unset/unreadable →
                                                                         // phoneLanguage(), saved at once; never rejects
export async function saveLanguage(language: AppLanguage): Promise<void>; // write, read back (rewrite once),
                                                                         // then apply; never rejects
```

`src/features/settings/useLanguage.ts`: `useLanguage()` (query `['language']`, `staleTime` /
`gcTime` Infinity, `networkMode: 'always'`, `retry: false`) and `useSetLanguage()` (writes the cache
in `onMutate`, then `saveLanguage`; mutation `scope: { id: 'language' }` so saves run one at a
time, in tap order). No foreground re-check: the phone language is read on first launch only.

## 3. `createStyles` (tokens.ts)

```ts
type LanguageTokens = { isArabic: boolean; fontFamily: string | undefined; typography: Typography };
export function createStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (t: LanguageTokens) => T,
): () => T;   // the hook: live language → cached sheet for that language
```

`fontFamily`, `typography` and `appLanguage` stop being module-level exports used for styles;
non-language tokens (spacing, radius, colours, elevation, icon, sizes) are unchanged.

## 4. Behaviour guarantees (tests target these)

- Picking a choice re-renders the visible screen in the new language and direction with no
  navigation; Settings keeps its scroll offset; each tab keeps search text, filters and scroll
  offset.
- Launch applies the stored choice before the first screen draws.
- Missing/unknown/unreadable stored value (including the removed `'system'`) is unset: resolved from
  the phone (`ar` → Arabic, `en` → English, else Arabic) and saved before the first screen draws.
- Once stored, the phone language is never read again (foreground or launch).
- The stored value is written and read back before the language is switched; quick successive
  picks end with storage, the app and the control on the last pick.
