---

description: "Task list for 011 Runtime Language Switch"
---

# Tasks: Runtime Language Switch

**Input**: Design documents from `specs/011-runtime-language-switch/` (spec.md incl. Clarifications 2026-12-10, plan.md, research.md R1–R8, data-model.md, contracts/language-ui.md, quickstart.md)

**Tests**: Included. Constitution VII requires tests for domain rules and important flows; spec FR-021 (Q3) requires the completeness check; Q2 requires state to be kept across a switch.

**Owner rules for this feature (2026-12-10)**:
- R2 Hermes check fails (wrong phone language, or no pickup on return to foreground) → add `expo-localization` without asking; record it in plan.md and research.md.
- Font conversion: every Arabic value stays exactly as today; Arabic screens are compared before and after, nothing may move.
- No Git writes unless the owner asks (Constitution X).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1–US6 from spec.md
- Paths are repo-relative (single Expo project: `src/`, `tests/`)

---

## Phase 1: Setup (checks before any code)

**Purpose**: settle the one open technical risk (R2) and record the Arabic baseline before anything changes.

- [X] T001 R2 phone check (Hermes locale), on the phone (OnePlus, Android 15) DEV build: add a temporary `__DEV__`-only `console.log` in `src/app/_layout.tsx` printing `new Intl.DateTimeFormat().resolvedOptions().locale` at launch and on every `AppState` change to `active`. Read it via Metro/logcat with the phone language set to (a) Arabic (Egypt), (b) English, (c) French, each at a cold launch; then (d) with the app in the background, change Arabic → English in phone settings and return to the app. PASS = (a) starts with `ar`, (b) `en`, (c) `fr`, and (d) the value after return is the new language (whether via the foreground event or Android re-creating the activity). Record values and verdict under "Evidence" at the end of this file and in `specs/011-runtime-language-switch/research.md` R2. Remove the temporary log.
- [X] T002 (not needed: T001 passed, expo-localization not added) Only if T001 FAILS (owner pre-approved 2026-12-10, do not stop to ask): `npx expo install expo-localization` (SDK 57 version), use `getLocales()[0]?.languageCode` in `phoneLanguage()` (T006) instead of `Intl`; rebuild and install the DEV build (if `npx expo prebuild` runs, revert its rewrite of the `package.json` `android`/`ios` scripts — cerebrum); repeat T001 (a)–(d) with the new source and record PASS. Update `specs/011-runtime-language-switch/plan.md` (Technical Context: dependency added, Constitution Check II row) and `research.md` R2 (decision changed, with the T001 values as the reason). If T001 passed, mark T002 `[X]` with "not needed (T001 PASS)".
- [X] T003 Arabic baseline screenshots, BEFORE any file in Phase 2–3 changes: on the phone, app in Arabic, light mode, font scale 1.0, same account and data throughout, capture with `adb exec-out screencap -p` into `D:/Android/nuqta-011-evidence/baseline/` one PNG per surface, named by surface: welcome, sign-in, sign-up, forgot-password, Home, Persons (list + search with text), Occasions, Transactions (list + filter chips + filter sheet), Settings (top + scrolled), About, Account, person details, person form (new + one validation error), occasion details, occasion form (+ date picker sheet), transaction details, transaction form (+ person selector sheet), sync issues (if reachable), one dialog (delete transaction), one toast (saved), one empty state (search with no results), session-check view if reachable. Repeat Home, Persons, Transactions, Settings, transaction form in dark mode. List the files under "Evidence". Also run `npm test` once on the untouched code and record the passed / skipped / failed counts as the baseline.

**Checkpoint**: R2 decided; Arabic baseline on disk.

---

## Phase 2: Foundational (blocking prerequisites)

**Purpose**: the language choice module, the root gate, the i18n settings and the per-language style helper. Every story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 [P] Write `tests/unit/settings/language.test.ts` first (must fail before T005/T006), mirroring `tests/unit/settings/appearance.test.ts`: `parseLanguage` → `'system' | 'ar' | 'en'`, and "Missing, unreadable or any other value → `'system'`" (null, `''`, `'fr'`, `'AR'`); `resolveLanguage('ar')`=`'ar'`, `('en')`=`'en'`, `('system')` = `'ar'` when the phone locale's language subtag is `ar` (test `ar`, `ar-EG`, `ar-SA`) else `'en'` (`en-US`, `fr-FR`); `loadLanguage` with nothing stored → `'system'` and calls `i18n.changeLanguage` with the resolved language; with `'en'` stored → `'en'`; AsyncStorage `getItem` rejects → `'system'`, never rejects; `saveLanguage('en')` changes language before `setItem('nuqta.language', 'en')`; `setItem` rejects → resolves, language still changed; foreground re-check: cached `'system'` + phone now `ar` → `changeLanguage('ar')`; cached `'en'` + phone `ar` → no change. Mock the phone locale through `phoneLanguage` (or `expo-localization` if T002 ran).
- [X] T005 Create `src/features/settings/language.ts` per contracts/language-ui.md §2: `LanguageChoice = 'system' | 'ar' | 'en'`, `LANGUAGE_KEY = 'nuqta.language'`, `parseLanguage`, `phoneLanguage()` (research R2: `Intl` default locale language subtag, or `expo-localization` if T002 ran), `resolveLanguage`, `loadLanguage` (read → parse → `await i18n.changeLanguage(resolveLanguage(choice))`; never rejects; read error → `'system'`), `saveLanguage` (change language first, then `setItem`; failed save `console.warn` in `__DEV__` only, never thrown). Comment style and structure as `src/features/settings/appearance.ts`.
- [X] T006 Create `src/features/settings/useLanguage.ts` per contracts/language-ui.md §2: `languageKey = ['language']`; `useLanguage()` (`queryFn: loadLanguage`, `staleTime`/`gcTime: Infinity`, `networkMode: 'always'`, `retry: false`); `useSetLanguage()` (`onMutate` writes the cache, `mutationFn: saveLanguage`); `useFollowPhoneLanguage()` subscribing to `AppState` `change` → `active`: when the cached choice is `'system'`, `i18n.changeLanguage(resolveLanguage('system'))` if it differs from `i18n.language`. T004 passes.
- [X] T007 Update `src/i18n/index.ts` (research R6): `fallbackLng: false`; in `__DEV__` only, `saveMissing: true` + `missingKeyHandler` that `console.error`s `[i18n] missing <lng>:<ns>:<key>`. Keep `lng: 'ar'` as the synchronous initial value (the gate switches before first draw). Keep the `appLanguage` export for now (removed in T021); update its comment to "startup value only; being removed by 011".
- [X] T008 Update `src/app/_layout.tsx` (research R4): rename `AppearanceGate` → `PreferencesGate`, render `null` until both `useAppearance()` and `useLanguage()` have settled; call `useFollowPhoneLanguage()` inside the gate. Splash hold unchanged. Add a case to `tests/integration/settings/settings-screen.test.tsx` or a new `tests/unit/settings/preferencesGate.test.tsx`: nothing renders while the language read is pending; after it resolves with `'en'` stored, `i18n.language === 'en'` before the first child renders.
- [X] T009 Add `createStyles` to `src/design-system/tokens.ts` per contracts/language-ui.md §3 and research R5: `languageTokens.ar = { isArabic: true, fontFamily: 'Tajawal', typography: <today's typography with weight600 = '500'> }`, `languageTokens.en = { isArabic: false, fontFamily: undefined, typography: <weight600 = '600'> }`; `createStyles(factory)` returns a hook that reads the language via `useTranslation()` and returns `StyleSheet.create(factory(languageTokens[lang]))`, built at most once per language per call site (cache inside the closure). Keep the old `fontFamily` / `typography` exports in place until T021. Write `tests/unit/design-system/createStyles.test.ts`: Arabic tokens deep-equal today's Arabic values (`fontFamily 'Tajawal'`; `headline`, `bodyStrong`, `amountSmall` weight `'500'`; every other typography entry identical to today's object), English tokens (`fontFamily undefined`, those three `'600'`); the hook returns the same object reference for repeated renders in one language and a different sheet after `changeLanguage('en')`.

**Checkpoint**: choice can be stored, loaded and applied before first draw; style helper exists and is proven to carry today's values.

---

## Phase 3: User Story 1 — Switch the whole app to the other language (P1) 🎯 MVP

**Goal**: the Language row switches every screen, sheet, dialog, toast, empty state and error at once, with no restart, keeping all state; font and weights follow the language.

**Independent Test**: from Arabic pick English on the Language row → Settings, header, tab bar English + LTR immediately, same scroll; other tabs keep search, filters, scroll; then walk every surface (quickstart steps 1, 2, 4).

### Tests for User Story 1

- [X] T010 [P] [US1] Write `tests/integration/settings/language-switch.test.tsx` (react-test-renderer, existing Settings test setup): (a) Settings renders the Language row with options in the order System, العربية, English and `'system'` selected by default; (b) pressing English → `i18n.language === 'en'`, row label renders "Language", AsyncStorage holds `'en'`, router not called, no toast shown; (c) a mounted Transactions tab screen with search text "abc" and the `RECEIVED` direction chip selected keeps "abc" and the selection after `changeLanguage('en')`, and its chip label renders in English; (d) Persons tab with search text keeps it. No snapshots.

### Implementation for User Story 1

- [X] T011 [P] [US1] Add keys to `src/i18n/locales/ar/settings.json` and `src/i18n/locales/en/settings.json`: `language.system` = ar "تلقائي" / en "System"; `language.ar` = "العربية" in both; `language.en` = "English" in both (contracts/language-ui.md §1).
- [X] T012 [US1] In `src/app/(app)/(tabs)/settings.tsx` replace `comingSoonRow('language', 'language')` with a `SettingsRow` (`key="language"`, icon `language`, `designSizeText`, label `settings:rows.language`) whose trailing is `SegmentedControl<LanguageChoice>` `size="compact"`, options `LANGUAGE_CHOICES = ['system', 'ar', 'en']` labelled `t(\`settings:language.${value}\`)`, `selected={language.data ?? 'system'}`, `onSelect={(c) => setLanguage.mutate(c)}`, `accessibilityLabel={t('settings:rows.language')}`. Update the file's doc comment (language is no longer an unbuilt row). Nothing else on the screen changes. T010 (a)(b) pass.
- [X] T013 [P] [US1] Convert to `createStyles` (rule for T013–T020: replace `const styles = StyleSheet.create({...})` with `const useStyles = createStyles((t) => ({...}))`, add `const styles = useStyles();` at the top of every component in the file that reads `styles`, take `fontFamily` / `typography` from `t` instead of the module imports, and **copy every value unchanged**; no layout, colour, spacing or copy change) — design system, the four `appLanguage` users, replacing `appLanguage === 'ar'` with `t.isArabic`: `src/design-system/AppHeader.tsx`, `src/design-system/BottomSheet.tsx`, `src/design-system/FilterChips.tsx`, `src/design-system/SegmentedControl.tsx`.
- [X] T014 [P] [US1] Convert to `createStyles` (rule in T013): `src/design-system/Badge.tsx`, `BalanceSummary.tsx`, `BottomNavigation.tsx`, `Button.tsx`, `CashFlowSummary.tsx`, `DatePickerSheet.tsx`, `Dialog.tsx`, `EmptyState.tsx`, `Fab.tsx`, `FormGroup.tsx`, `FormScreen.tsx`, `FormSelector.tsx`, `GroupedRow.tsx` (all under `src/design-system/`).
- [X] T015 [P] [US1] Convert to `createStyles` (rule in T013): `src/design-system/MoneyInput.tsx`, `MonthlyBars.tsx`, `NotesCard.tsx`, `OccasionRow.tsx`, `OptionList.tsx`, `PersonRow.tsx`, `SearchInput.tsx`, `SettingsRow.tsx`, `TextInput.tsx`, `Toast.tsx`, `TransactionRow.tsx` (all under `src/design-system/`). `TextInput`, `SearchInput`, `MoneyInput` font on the native input comes from `t.fontFamily` too.
- [X] T016 [P] [US1] Convert to `createStyles` (rule in T013), tab screens: `src/app/(app)/(tabs)/index.tsx`, `occasions.tsx`, `persons.tsx`, `settings.tsx` (after T012), `transactions.tsx`.
- [X] T017 [P] [US1] Convert to `createStyles` (rule in T013), pushed screens: `src/app/(app)/about.tsx`, `src/app/(app)/account/index.tsx`, `src/app/(app)/sync-issues.tsx`, `src/app/(app)/occasion/new.tsx`, `src/app/(app)/occasion/[id]/index.tsx`, `src/app/(app)/occasion/[id]/edit.tsx`, `src/app/(app)/person/new.tsx`, `src/app/(app)/person/[id]/index.tsx`, `src/app/(app)/person/[id]/edit.tsx`, `src/app/(app)/transaction/new.tsx`, `src/app/(app)/transaction/[id]/index.tsx`, `src/app/(app)/transaction/[id]/edit.tsx`.
- [X] T018 [P] [US1] Convert to `createStyles` (rule in T013), auth screens: `src/app/(auth)/callback.tsx`, `forgot-password.tsx`, `reset-password.tsx`, `sign-in.tsx`, `sign-up.tsx`, `welcome.tsx`.
- [X] T019 [P] [US1] Convert to `createStyles` (rule in T013), feature views and dev screens: `src/features/auth/SessionCheckView.tsx`, `src/features/sync/BlockedStoreView.tsx`, `src/features/sync/OtherAccountData.tsx`, `src/features/transactions/TransactionForm.tsx`, `src/dev/DesignSystemPreview.tsx`, `src/app/dev/hermes-bigint.tsx`.
- [X] T020 [US1] Sweep: Grep `src/` for any remaining import of `fontFamily` or `typography` from `tokens` outside `tokens.ts`, any `StyleSheet.create` still using them, and inline `style={{ ... fontFamily ... }}` / `...typography.` in JSX; convert each (rule in T013). Expected after the sweep: zero hits.
- [X] T021 [US1] Remove `appLanguage` from `src/i18n/index.ts` and the module-level `fontFamily`, `isArabic`, `weight600` and language-fixed `typography` from `src/design-system/tokens.ts` (keep `tokens` default export without them; spacing, radius, colours, elevation, icon, sizes unchanged). `npm run typecheck`, `npm run lint`, `npm test` all green (T003 baseline counts + the new tests).
- [X] T022 [US1] Arabic before/after comparison (owner rule): with the same account, data, light mode and font scale 1.0 as T003, capture every T003 surface again into `D:/Android/nuqta-011-evidence/after/` (same names, light + the dark set). Compare each pair (view both images; any moved, resized, re-weighted or re-fonted element is a defect: fix it in the converted file and re-capture). Only differences allowed: live content (clock, sync state) and the Settings Language row (now a control instead of a chevron row). Record pair list + verdict under "Evidence".
- [X] T023 [US1] Phone check of US1 in English and back (quickstart steps 1, 2): switch timing < 1 s (SC-001, 10 tries), Settings scroll kept, Transactions search + filter + scroll and Persons search + scroll kept, chip labels translated (SC-007). Record under "Evidence".

**Checkpoint**: MVP — the whole app switches live in both directions with today's Arabic look intact.

---

## Phase 4: User Story 2 — Layout and icons mirror with the language (P1)

**Goal**: direction-dependent layout and icons follow the live language; non-directional icons do not flip.

**Independent Test**: quickstart step 3 in both languages.

- [X] T024 [US2] Audit for direction fixed at load or tied to the phone: Grep `src/` for `I18nManager`, `isRTL`, module-scope `i18n.dir()` / `i18n.language`, hard `'left'`/`'right'` in `textAlign`, `left:`/`right:`/`marginLeft`/`paddingRight` etc. in styles, and `scaleX: -1`. For each hit decide: symmetric or deliberately LTR (About credit/version, `MonthlyBars` overlays with equal `left`/`right`) → leave and note; otherwise switch to `start`/`end` or a render-time `i18n.dir()` read. Record the list and decisions under "Evidence". No change to Arabic placement (re-check affected surfaces against T003).
- [X] T025 [US2] Phone check in English then Arabic (quickstart step 3): FAB side, header back action side, row chevrons, list and section-title alignment, input text alignment, segmented control and chip order, Home chart (oldest month at the start edge), sheets and dialogs match the screen; close/add/search/sync/palette icons unflipped; About credit + version LTR in both. Record under "Evidence".

**Checkpoint**: US1 + US2 complete.

---

## Phase 5: User Story 3 — First launch picks the language from the device (P2)

**Goal**: with nothing usable stored, the phone language decides once (`ar` → Arabic, `en` → English, anything else → Arabic), the result is stored at once and never re-resolved. (Rewritten 2026-12-10: the System option was removed by the owner.)

**Independent Test**: quickstart steps 7 and 8.

- [X] T026 [US3] First-launch resolution (quickstart steps 7, 8): unit cases in `tests/unit/settings/language.test.ts` for an Arabic / English / French phone, an old stored `'system'` value and an unreadable store, each applied and saved; once stored, a phone change is ignored. Phone: old stored `'system'` → launch on the en-EG phone → English, stored `en`. Record under "Evidence".

---

## Phase 6: User Story 4 — The choice survives restarts, per device (P2)

**Goal**: stored choice applied from the first drawn screen; kept across sign-out and account switches.

**Independent Test**: quickstart step 6.

- [ ] T027 [US4] Phone check (quickstart step 6): English → force-close → reopen ×10, first screen English and LTR with no flash of Arabic or RTL (SC-005); sign out → welcome / sign-in / sign-up / forgot-password in English; sign in again → English. Record under "Evidence" (T008 covers the gate logic).

---

## Phase 7: User Story 5 — Numbers, dates and money follow the language, digits stay Western (P2)

**Goal**: formats follow the live language; every displayed digit is 0–9.

**Independent Test**: quickstart step 5.

- [X] T028 [P] [US5] In `src/i18n/locales/ar/transactions.json` change `validation.amountTooLarge` from "أكبر مبلغ مسموح هو ١٠ مليون جنيه." to "أكبر مبلغ مسموح هو 10 مليون جنيه." (digits only; FR-013).
- [X] T029 [US5] Audit formatted values that would not re-render on a switch (FR-014): Grep `src/` for `formatAmount`, `formatCompactAmount`, `formatNumber`, `formatCalendarDate`, month formatting and `Intl.` calls inside `useMemo`/`useCallback` whose dependency list lacks the language, inside TanStack `select`/query results, or at module scope. Fix each by adding the language to the dependencies or moving the call to render. Record the list under "Evidence". Add a case to `tests/integration/settings/language-switch.test.tsx`: a mounted Home / Transactions screen shows the currency label "ج.م" in Arabic and "EGP" after `changeLanguage('en')`.
- [X] T030 [US5] Phone check (quickstart step 5) in both languages: amount 1,234.50 with ج.م / EGP, dates, month labels, date picker names, counts; zero Arabic-Indic digits (SC-004); the largest-amount error shows "10". Record under "Evidence".

---

## Phase 8: User Story 6 — Nothing half-translated (P3)

**Goal**: a missing or empty text, or a used key absent from either language, fails the test run.

**Independent Test**: run the completeness test; delete one key / reference one missing key → it fails naming it.

- [X] T031 [US6] Write `tests/unit/i18n/completeness.test.ts` (research R7; existing per-namespace parity tests stay): (1) for each namespace in `src/i18n/index.ts` (`auth`, `common`, `persons`, `occasions`, `sync`, `transactions`, `home`, `settings`), ar and en flat key sets are equal and every value is a non-empty trimmed string; (2) scan `src/**/*.{ts,tsx}` (fs + regex, no new dependency) for `t('…')`, `t("…")` and `i18nKey="…"` literals, resolve the namespace (explicit `ns:` prefix → else the file's first `useTranslation('ns')` / `useTranslation(['ns', …])` namespace → else `auth`), and assert the key exists in both languages; also cover keys passed as strings to `t(fieldState.error.message)` by asserting every message string in `src/features/*/schemas.ts` exists; (3) every `` t(`…${…}…`) `` site must match an entry in a table in the test listing its possible values — at least: `card.${'received'|'paid'…}` (home), `common:add.${…}`, `types.${OccasionType}` (occasions), `common:balance.row.${BalanceStatus}`, `settings:rows.${…}`, `settings:appearance.${AppearanceChoice}`, `settings:language.${AppLanguage}`, `settings:about.${…}`, `common:currency.${'EGP'}`, `occasions:types.${…}`, `transactions:direction.${'received'|'paid'}`, `field.${…}` (sync), `direction.${'received'|'paid'}`, `resetPassword.fields.${…}`, `signIn.fields.${…}`, `signUp.fields.${…}`, `marker.${…}`, `balance.summary.${…}`, `nav.${…}`, `sync:marker.${…}`, `balance.row.${…}` — values taken from the TS union types / arrays in code where they exist; any template site not in the table fails with its file and line; (4) no value in either language matches `/[٠-٩۰-۹]/`. Add a comment showing how to prove it fails (delete a key → test names it).
- [X] T032 [US6] Run T031; for every failure, fix the source of truth: a key missing in one language → add it using the other language's meaning and list it under "Evidence" as **new copy for owner review**; a used key missing in both → fix the code reference if it is a typo, else add the key in both languages (owner review); an empty value → fill and list. Do not change existing wording. Re-run until green.

---

## Phase 9: Polish & Cross-Cutting

- [X] T033 Full gates: `npm run typecheck` 0 errors, `npm run lint` 0, `npm test` all green; record counts (before → after) under "Evidence". Prettier check only on changed files (cerebrum: repo-wide check reports untouched CRLF files).
- [ ] T034 Full phone walk-through (quickstart step 4, SC-002, SC-008): every tab, pushed screen, sheet, dialog, toast, empty state, validation error and the sync-issues screen, in English and in Arabic, light and dark: no other-language app text, raw key or wrong direction; English font is the phone's font, Arabic is Tajawal; font scale 2.0 spot check on Settings (Language control wraps under its label like Appearance). Capture evidence into `D:/Android/nuqta-011-evidence/walkthrough/` and record the result.
- [ ] T035 Bookkeeping: update `specs/011-runtime-language-switch/checklists/requirements.md` if anything changed, `.wolf/STATUS.md` (011 state, gates, next step), `.wolf/cerebrum.md` (learnings: `createStyles` is the only way to style text; no `fallbackLng`; R2 outcome), `.wolf/buglog.json` for any bug fixed during T022–T034. No Git writes unless asked.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1**: T001 → T002 (conditional). T003 must finish before T009 and any T013–T021 edit.
- **Phase 2**: after Phase 1. T004 before T005/T006 (test first); T005 → T006 → T008; T007 and T009 independent of T005/T006.
- **Phase 3 (US1)**: after Phase 2. T011 → T012; T012 before T016 (both touch `settings.tsx`). T013–T019 parallel with each other; T020 → T021 → T022 → T023.
- **Phases 4–8**: after T021 (code is in its final shape). T024 before T025. T028 any time after Phase 2. T031 → T032.
- **Phase 9**: after all stories.

### User story dependencies

- US1: needs Phase 2. Everything else builds on US1's converted styles.
- US2: needs T021 (audit on final code); otherwise independent of US3–US6.
- US3, US4: logic delivered in Phase 2; their tasks are phone checks, runnable once US1 is done.
- US5: T028 independent; T029 needs final code (after T021).
- US6: independent of US2–US5; best after T012 so the new `settings:language.*` keys are covered.

### Parallel opportunities

- Phase 2: T004, T007, T009 together.
- Phase 3: T010, T011 together; then T013, T014, T015, T016 (after T012), T017, T018, T019 together (disjoint files).
- After T021: T024, T028, T029, T031 together.

---

## Parallel Example: User Story 1

```text
Task: "T013 Convert AppHeader, BottomSheet, FilterChips, SegmentedControl to createStyles"
Task: "T014 Convert Badge … GroupedRow to createStyles"
Task: "T015 Convert MoneyInput … TransactionRow to createStyles"
Task: "T017 Convert pushed screens to createStyles"
Task: "T018 Convert auth screens to createStyles"
Task: "T019 Convert feature views and dev screens to createStyles"
```

---

## Implementation Strategy

### MVP first (US1)

1. Phase 1 (R2 decided, Arabic baseline captured).
2. Phase 2 (choice, gate, i18n, `createStyles`).
3. Phase 3 → **STOP and validate**: T022 (Arabic unchanged) and T023 (live switch, state kept).

### Incremental delivery

US2 audit + mirroring check → US3/US4 phone checks → US5 digits + format audit → US6 completeness → Phase 9 gates and full walk-through.

---

## Notes

- [P] = different files, no dependency on an incomplete task.
- The font conversion (T013–T021) changes ~55 files but no values; any visual difference in Arabic found in T022 is a defect, not an accepted change.
- Commit only on the owner's explicit request.

## Evidence

Screenshots stay local (they show the test account): `D:/Android/nuqta-011-evidence/` (`baseline/`, `after/`, `t023/`).

- **T001 (R2)**: PASS. Hermes `Intl.DateTimeFormat().resolvedOptions().locale` follows the phone (ar-EG / en-EG / fr-FR) on launch and on return to the foreground → **expo-localization not added; T002 not needed**.
- **T003 baseline**: 33 screenshots (28 light, 5 dark). Jest before: 994 passed / 59 skipped / 0 failed.
- **T013–T021**: 48 files converted by codemod; a script compared every converted style sheet with HEAD after undoing only the expected rewrites → all 48 value-identical. Inline uses (AppHeader, BottomNavigation, SettingsRow, SessionCheckView, BlockedStoreView) read `useLanguageTokens()`. `appLanguage` and module `fontFamily` / `typography` removed; grep finds no other use. Gates: typecheck 0, lint 0, jest **1018 passed / 59 skipped / 0 failed**.
- **T022 Arabic before/after**: PASS. Debug build, same account/data, font scale 1.0; pixel diff below the status bar (threshold 24/255):
  - 27 pairs pixel-identical: all tabs light + dark (Home, Home scrolled, Persons, Transactions, Occasions), add sheet, Account, About, person details/edit/new/new-errors/selector, transaction details/edit/new/form (dark), delete dialog, filter sheet, occasion details/form/form-errors, type option sheet, date picker.
  - Allowed differences only: Settings top/scrolled/toast (light) and Settings (dark) differ only from the Language row down (it is a segmented control now, ~25 px taller; dark Settings also shows Dark instead of System selected); persons search / no-results differ only in the text cursor (726 / 396 px).
- **T023 live switch (debug build)**:
  - **SC-001 FAIL on the debug build**: 10 tries (5 → English, 5 → Arabic), frames polled after each tap: the screen is fully the old language at ~1.0 s and fully the new one by ~1.2–1.6 s (switch lands between ~1.0 and ~1.6 s; atomic, no half-switched frame). Cause: one synchronous re-render of every mounted tab (Transactions list has 2007 rows, Persons 453). Release-build timing not measured (needs a rebuild: owner's call).
  - State kept, both directions: Settings scroll offset; Transactions search "Person" + Received filter + list scroll; Persons search "Ali". Chips translated (All (2007) / Received (1023) / Paid (984); All / You owe / Owes you / Settled). Tab bar, FAB and header mirror.
  - Finding (not 011 scope so far): English text renders in a very thin face on the phone (OnePlus system font), titles included.
  - Phone left on Appearance = System, Language = System.
- **T023 SC-001 on a release build (owner request 2026-12-10)**: `assembleRelease -PreactNativeArchitectures=arm64-v8a -Pandroid.enableMinifyInReleaseBuilds=false` (no R8; bundle contains 011 code; debug-key signed → `adb install -r` over debug, data kept). All tabs visited first; Settings at top; 10 switches alternating English ↔ العربية. Timing taken on the phone: phone clock before/after `input tap`, then title-band frames every ~140 ms (raw screencap), each compared with settled references.
  - Switch landed after +8…+153 ms and **by +172…+336 ms** from tap injection in all 10 tries (≤ ~425 ms counted from the start of the tap command). **SC-001 PASS on release.** No in-between frame: old title, then new title.
  - Debug-build figure (~1.0–1.6 s) is a dev-mode cost, not the shipped behaviour.
  - Side check: release build, choose System → force-close → reopen: opens English with System selected (choice persisted). An earlier stored 'ar' after the debug session (System had been tapped and shown) could not be reproduced; noted, not explained.
  - English text still renders very thin in release (open finding).

### 2026-12-10 — owner change: two options only (العربية | English), System removed

- Owner instruction mid Phase 4–9: no System/auto option. Type `AppLanguage = 'ar' | 'en'` only (`LanguageChoice` deleted). First launch with nothing stored (or an unknown/old auto value, or an unreadable store): phone language `ar` → Arabic, `en` → English, anything else → Arabic; saved at once, never re-resolved. Foreground phone-language follow (`followPhoneLanguage` / `useFollowPhoneLanguage`) deleted. The control shows the APPLIED language (`i18n.language`), not the cache. Owner chose to keep the segmented control (2 segments) in the Settings row; no new screen. `settings:language.system` removed from ar + en.
- Spec impact (edited 2026-12-10): spec.md — Context, Clarification Q1 marked Superseded + owner-change bullet, User Story 3 rewritten ("First launch picks the language from the device"), Edge cases "Stored choice unreadable" and "Phone language changes while closed", FR-001, FR-002, FR-004, FR-005, FR-006, FR-019, Key Entities (merged into "Language"), SC-006, Assumptions (Default, Control shape, Language detection, Signed-out screens). contracts/language-ui.md — control, options, selected value, copy table (`language.system` row removed), module interface, `useLanguage`, guarantees. data-model.md §1–§3, quickstart.md steps 7–8, plan.md summary + first-launch bullet, research.md R2 "superseded in part" note. tasks.md — Phase 5 / T026 rewritten. Line 9 of spec.md (the owner's original input, verbatim) left unchanged on purpose.
- Anomaly ("stored العربية while System shown"): reproduced in a unit test (`languageSave` (c): two quick taps, slow first switch → storage ends on the FIRST tap). Cause: `saveLanguage` switched before writing, so overlapping saves wrote out of order. Fix: write → read back → rewrite once → then switch; `useSetLanguage` mutation `scope: { id: 'language' }` runs saves one at a time. Phone: NOT reproduced — release 5 tries (switch lands before a 2nd adb tap), debug 6 tries with the old order temporarily restored, 6 tries with the fix; all stored the last tap.
- Phone evidence (debug build, `D:/Android/nuqta-011-evidence/two-options/`): old stored auto value → launch → re-resolved from en-EG phone and stored `en` (read from RKStorage); 01 English Settings: 2 segments, English marked; tap العربية → stored `ar`, 02 Arabic; force-close + reopen → 03 Arabic, العربية marked, stored `ar`.
- T024 audit (done): no `I18nManager`, `isRTL`, `scaleX: -1`; every `left`/`right` is an equal pair (MonthlyBars overlays, SearchInput/SettingsRow/TextInput full-width overlays) → symmetric, left; `textAlign` left/right only from render-time `i18n.dir()`; every render-time `i18n.dir()`/`i18n.language` reader gets `i18n` from `useTranslation()` (re-renders on switch); `SettingsRow` `writingDirection: 'ltr'` is the deliberate About version line. No change needed.
- T028 (done): ar `validation.amountTooLarge` "١٠" → "10".
- T029 (done): formatters are per-language caches called at render; `usePersons` memo lists `i18n.language`; `issueTitle` called at render. `OtherAccountData` used `toLocaleDateString(lang)` without `numberingSystem` → added `'latn'` (defensive; Node ICU already gives Western digits for `ar`). New integration case `language-switch` (a2): a mounted Transactions row date "7 ديسمبر 2026" → "7 December 2026" (rows carry no currency label, so the date stands in for ج.م ↔ EGP).
- Migration test (owner item 1): `language.test.ts` (c2) — stored literal `'system'` → unset → resolved from the phone (ar-EG → ar, en-US → en, fr-FR → ar) and saved. 20 / 20 pass.
- SC-001 re-measured on release (switch path changed since T023: write → read back → switch): 10 / 10 land by 150–321 ms (T023: 172–336 ms).
- T027 (release, `D:/Android/nuqta-011-evidence/t027-cold-launch/`): English stored → force-close → reopen ×10: every frame splash then English LTR, no Arabic frame. Control run with Arabic stored ×3 → Arabic frames detected (`t027-cold-launch-ar/`), so the check can see a wrong language. **Sign-out part not done**: signing back in needs the test account's password, which I do not have; sign-out not attempted.
- T030 (release, `D:/Android/nuqta-011-evidence/t030-formats/`): Arabic — Home ج.م and Arabic month names, Transactions chips (2007)/(1023)/(984), dates "8 ديسمبر 2026", error "أكبر مبلغ مسموح هو 10 مليون جنيه.", date picker "ديسمبر 2026" with Arabic weekdays (week starts Saturday). English — EGP, September–December, "8 December 2026", "Max amount is 10 million EGP", picker "December 2026", Sun–Sat. Zero Arabic-Indic digits seen. The account has no amount with decimals, so 1,234.50 was not shown on the phone (covered by `formatAmount` unit tests); the amount input shows the typed text as is (unchanged behaviour). Nothing saved.
- T031 / T032: `tests/unit/i18n/completeness.test.ts`, 13 tests pass; proven to fail (deleted en `settings:rows.language` → (1) and (2) name it; a `t(\`foo.${k}\`)` probe → (3) names file and line; both reverted). Only finding: `sync` count forms differ by language (ar `…Few`, en `…One` for pending, offlinePending, waiting, attention, cascade.body, cascade.refused, signOut.pendingBody, signOut.blockedNote, signOut.confirmDelete). Deliberate (`countKey` in `useSyncStatus.ts`), so the test allows a language's own form beside a base key present in both. **No new copy; no string changed by T032.**
- T033 gates: `npm run typecheck` 0 errors; `npm run lint` 0 problems; jest 129 suites (124 pass, 5 skipped), tests 1038 pass / 59 skipped / 0 fail (before 011: 994 / 59 / 0; after MVP: 1018 / 59 / 0).
- T034 (debug build, `D:/Android/nuqta-011-evidence/walkthrough/en-dark/`): English dark captured — tabs, Settings scrolled, coming-soon toast, About, Delete-account dialog (dismissed), Home add sheet, Account: all English LTR. **Not finished.** During the run the app turned Arabic while storage still held `en` (control showed العربية = applied `ar`) — see the open finding below. Files `signout-dialog`, `people-list`, `person-details`, `people-filter-sheet`, `person-new`, `person-new-validation` in `en-dark/` are actually Arabic captures from after the flip.
- **Open finding (FR-002 / FR-018 risk): applied language fell back to Arabic while `en` stayed stored.** Debug build, same app process (no restart, no Metro bundle or reload logged). Between 18:27:27 (last English capture) and 18:28:07 (first Arabic capture) the app sat idle on Account, the screen timed out (30 s) and locked, and a sync pull ran on return (18:28:03). Not caused by: Sign out tap (repeated, stays English), background → foreground (stays English), Account screen, i18next async init (resources are inline, so `init` is synchronous). Only two code paths can set Arabic: `i18n/index.ts` `init({ lng: 'ar' })` and `language.ts` `apply`; a save of `ar` did not happen (storage `en`). Relaunch restores English. Lock-screen repro pending: the phone is at a secure lock screen I cannot pass.
