# Research: Runtime Language Switch (011)

Every decision below was checked against the code on `feature/011-runtime-language-switch`
(2026-12-10). "Today" means the code on `master` at `5962a2f`.

## What already follows the live language (no work)

Most of the app already reads the language at render time through `useTranslation()`, which
re-renders the component on i18next's `languageChanged` event:

- **Direction**: the root view (`src/app/_layout.tsx`) sets `direction: i18n.dir()`; `BottomSheet`
  and `Dialog` set it again on their own native root. Chevrons in `AppHeader`, `SettingsRow`,
  `FormSelector`, `OccasionRow` and `DatePickerSheet` are picked from `i18n.dir()`. `TextInput`
  and `SearchInput` align from `i18n.dir()`. The FAB uses `end`; `MonthlyBars` follows the row
  direction.
- **Formats**: `formatAmount` / `formatNumber` (`src/lib/money.ts`), `formatCalendarDate` and the
  month formatter (`src/lib/dates.ts`) and the date picker take the language per call, cache one
  formatter per language and pass `numberingSystem: 'latn'`.
- **Sorting**: `usePersons` re-sorts in a `useMemo` keyed on `i18n.language`.
- **Error text**: no screen shows raw server or exception text; form errors are i18n keys and
  service failures map to `errors.*` keys (FR-022 already holds; the walk-through re-checks it).
- **State**: tab screens stay mounted (`expo-router` Tabs default) and nothing is keyed on the
  language, so a re-render keeps search text, filters and scroll position (FR-024). Pushed
  screens open above the tab bar, so none is open while Settings shows.

## R1 — Switching mechanism: `i18n.changeLanguage` in place

**Decision**: switch with `i18n.changeLanguage(resolved)`; no restart, no remount, no
`I18nManager.forceRTL`.

**Rationale**: everything listed above already reacts to it, and an in-place re-render is the only
way to keep every tab's state (Clarification Q2).

**Alternatives rejected**: `I18nManager.forceRTL` + reload (needs a restart, spec forbids it; the
app has never used `I18nManager`); re-mounting the tree on a `key` (loses search, filters and
scroll, against FR-024).

## R2 — Phone language for "System": Hermes `Intl`, no new dependency

> Superseded in part (owner, 2026-12-10): there is no System choice and no foreground re-check.
> The Hermes `Intl` read below is still how the first launch picks a language (spec FR-006).

**Decision**: `resolveLanguage('system')` reads
`new Intl.DateTimeFormat().resolvedOptions().locale` and returns `'ar'` when its language subtag is
`ar`, else `'en'`. Re-read on every launch and whenever the app returns to the foreground
(`AppState` → `active`) while the choice is System.

**Rationale**: Hermes on Android takes its default locale from the phone's first preferred
language, which is the spec's definition (Assumption "Arabic detection"). It needs no package. On
Android a system language change also re-creates the activity (`locale` is not in the manifest's
`configChanges`), so the app redraws and resolves again even without the foreground check.

**Verification gate**: the first implementation task confirms on the phone (OnePlus, Android 15)
that the value is `ar-…` / `en-…` / `fr-…` as the phone is switched, including a change made while
the app is in the background. If Hermes returns a stale or wrong value, the fallback is
`expo-localization` (`getLocales()[0].languageCode`). **Owner pre-approved 2026-12-10**: if Hermes
does not report the phone language correctly, or does not pick up a change on return to the
foreground, add `expo-localization` without stopping to ask, and record the result here and in
plan.md.

**Alternatives rejected**: `I18nManager.getConstants().localeIdentifier` (read once when the module
loads, so it never sees a change); adding `expo-localization` up front (a dependency the platform
may not need).

## R3 — Stored choice: AsyncStorage, the Appearance pattern

> Superseded in part (owner, 2026-12-10): values are `ar | en` only; missing/unknown/unreadable →
> resolved once from the phone and saved; `saveLanguage` writes, reads back, then switches (see
> contracts/language-ui.md). The text below is the original decision.

**Decision**: `src/features/settings/language.ts` mirrors `appearance.ts`: key `nuqta.language`,
values `system | ar | en`, `parseLanguage` maps missing/unknown → `system`, `loadLanguage` never
rejects (read error → `system`), `saveLanguage` applies first, then saves (save error logged in
dev only). `useLanguage` / `useSetLanguage` mirror `useAppearance` / `useSetAppearance` (TanStack
owns the lifecycle, Constitution VIII).

**Rationale**: same per-phone, not-on-account rule as Appearance (FR-017); reuses the existing
dependency, test mock and gate.

## R4 — Before the first screen: extend the existing gate

**Decision**: rename `AppearanceGate` in `src/app/_layout.tsx` to `PreferencesGate` and also wait
for `useLanguage()`. `loadLanguage` calls `i18n.changeLanguage` before it resolves. The native
splash stays up until then (already wired). i18next keeps initialising synchronously with `'ar'`;
nothing renders before the gate.

**Rationale**: FR-018 (no flash) with one extra AsyncStorage read, the same cost as 010.

## R5 — Font and weights: per-language style sheets

**Problem**: `tokens.ts` fixes `fontFamily` (`'Tajawal'` / `undefined`) and the "600" weights
(`'500'` in Arabic, `'600'` in English) from `appLanguage` when the module loads, and 55 files bake
them into a module-level `StyleSheet.create`. Four components also pick a heading weight from
`appLanguage`.

**Decision**: one helper in `tokens.ts`:

```ts
createStyles((t) => ({ ... }))   // returns a useStyles() hook
```

`t` carries `fontFamily`, `typography` and `isArabic` for one language. The hook reads the live
language, builds each language's sheet once (cached) and returns it. Each file changes
`const styles = StyleSheet.create({...})` to `const useStyles = createStyles((t) => ({...}))` and
adds `const styles = useStyles()` in each component that uses `styles`. Values are copied from
today's sheets, so the Arabic output stays the same. `appLanguage` is deleted.

**Rationale**: the only option that changes font and weights live and keeps today's exact Arabic
and English values (FR-016, FR-023). One helper, used the same way everywhere (Constitution V).

**Alternatives rejected**:
- A shared `Text` wrapper that injects the font and maps weights: smaller diff, but a raw `'600'`
  written in a screen (e.g. Settings section titles) cannot be told apart from the `weight600`
  token, so Arabic weights would change.
- Mutating token objects: values are copied into style sheets when the module loads, and RN
  freezes them in dev.
- Tajawal in English too: changes how English looks (FR-016).
- Remount on change: rejected in R1.

## R6 — No silent fallback

**Decision**: i18next `fallbackLng: false` (today `'en'`, which hides missing Arabic). In dev, a
`missingKeyHandler` (`saveMissing: true` in `__DEV__` only) logs `console.error` with the key and
language. Release behaviour of a missing key is i18next's default (the key shows), which the
completeness check prevents from shipping.

## R7 — Completeness check (Clarification Q3)

**Decision**: one test, `tests/unit/i18n/completeness.test.ts`, replacing nothing that exists (the
three per-namespace parity tests stay):

1. **Parity**: for every namespace registered in `src/i18n/index.ts`, ar and en have the same flat
   key set, and every value is a non-empty string.
2. **Used keys exist**: scans `src/**/*.{ts,tsx}` for `t('…')` / `t("…")` and `i18nKey` literals,
   resolves the namespace (explicit `ns:` prefix, else the file's `useTranslation(...)` first
   namespace, else `auth`, the default), and asserts each key exists in both languages.
3. **Keys built at runtime**: every `` t(`…${…}…`) `` site must match an entry in a table in the
   test that lists its possible values (e.g. `transactions:direction.${received|paid}`); each
   expansion must exist in both languages. A template not in the table fails the test, so a new
   one cannot be added unchecked.
4. **Western digits**: no value in either language contains `[٠-٩۰-۹]`.

**Rationale**: covers both halves of Q3 with plain Jest and a regex scan; no extraction tool or new
dependency. Known current hits for rule 4: `ar/transactions.json` `validation.amountTooLarge`
("١٠ مليون").

## R8 — Language row control

> Superseded in part (owner, 2026-12-10): two segments only (العربية | English);
> `settings:language.system` removed. The text below is the original decision.

**Decision**: the existing `SegmentedControl` (`size="compact"`), like Appearance. Labels: new keys
`settings:language.system` (تلقائي / System), `settings:language.ar` ("العربية" in both files),
`settings:language.en` ("English" in both files). Writing the language names as keys keeps "no
hard-coded user text" (Constitution VI) and passes the parity check.

**Check**: the compact control must fit "تلقائي | العربية | English" on the phone's width in both
languages; the phone pass confirms it (it holds three short labels today for Appearance).

## Things checked and left alone

- Push-animation direction of the stack is not tied to the language today (no `I18nManager`); not
  changed (FR-023).
- The launcher app name, splash, OS permission prompts, the keyboard and the Google sign-in web
  page follow the phone, not the app; outside the app's control and outside SC-002.
- Typed Arabic-Indic digits are still accepted by `parseAmount` (unchanged).
