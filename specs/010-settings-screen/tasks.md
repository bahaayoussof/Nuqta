---

description: "Task list for 010 Settings Screen"
---

# Tasks: Settings Screen (010)

**Input**: `specs/010-settings-screen/` — [plan.md](plan.md), [spec.md](spec.md) (incl. Clarifications 2026-12-09), [research.md](research.md), [data-model.md](data-model.md), [contracts/settings-ui.md](contracts/settings-ui.md), [quickstart.md](quickstart.md)

**Tests**: Required. SC-007 asks for an automated check of the appearance logic. Plan R11 names four test files: `tests/unit/settings/appearance.test.ts`, `tests/unit/settings/placement.test.ts`, `tests/unit/sync/syncIndicator.test.ts` (edit) and `tests/integration/settings/settings-screen.test.tsx`.

**Owner decisions settled (2026-12-09), not to be re-asked**:
- The English app name is "Nuqta" (from `home:header.title`), so About reads "About Nuqta".
- `android.versionCode` stays unset and parked; 010 does not touch `app.json`.
- The English labels in contract §6 are approved as written.
- The two new icons are Solar Broken `palette` and `cloud-check`; the owner judges the drawings in the phone pass (T016).

**Order**: follows plan "Implementation order" steps 1–5. Safety rule (plan step 3): one task, T008, does all of these together, so the indicator is never on zero screens and never shows the old strip look on a tab:
- removes the indicator from the four tabs;
- switches it to `SettingsRow`;
- deletes `SyncStatusBar`;
- puts the indicator on the Settings screen.

**Repo rules for every task**: read `.wolf/cerebrum.md` Do-Not-Repeat first. Several source files are CRLF, so normalise line endings for exact-string edits. Every new text style takes `fontFamily` from tokens. Align start-edge text with the parent's `alignItems: 'flex-start'`, never `textAlign` (bug-035). Never name an i18next variable `count`. No Git writes.

**Gate notation**:
- **G-task** = `npm run typecheck` 0 errors + `npm run lint` 0 errors + the named Jest suites green.
- **G-full** = G-task + full `npm test` green. The baseline is 929 passed / 59 skipped (009); the new or changed 010 tests are added on top, with 0 failed.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1 = Open Settings, US1b = Sync row in Settings only, US2 = Appearance, US3 = Version + About

---

## Phase 1: Setup

**Purpose**: Record the starting point so later gates compare against real numbers.

- [X] T001 Record the baseline on `feature/010-settings-screen`. Run `npm run typecheck`, `npm run lint` and `npm test`, and write the three results (errors / passed / skipped / failed) under "Evidence" at the end of `specs/010-settings-screen/tasks.md`. No source changes. **Verify**: the numbers are written down. If they differ from 929 / 59 / 0, write down the difference and use the new numbers as the baseline. **Gate**: none (measurement only).

---

## Phase 2: Foundational

No separate foundational work. The shared pieces (`SettingsRow`, icons, the `synced` string) are built in Phase 4, the first place that needs them, in plan order.

---

## Phase 3: User Story 2 — Appearance logic and start-up gate (Priority: P1) — plan steps 1–2

**Goal**: The stored appearance choice exists, applies through `Appearance.setColorScheme`, and is applied before the first screen draws. There is no UI control yet (that is T012).

**Independent Test**: `tests/unit/settings/appearance.test.ts` is green. On a dev build, writing `nuqta.appearance = "dark"` into AsyncStorage (or calling the save helper from a dev console) and cold-starting shows the first screen dark, with the phone in light mode.

- [X] T002 [US2] Create `src/features/settings/appearance.ts` and `src/features/settings/useAppearance.ts` (research R1–R4, data-model §1).
  - **`appearance.ts`** exports:
    - `type AppearanceChoice = 'system' | 'light' | 'dark'`
    - `APPEARANCE_KEY = 'nuqta.appearance'`
    - `parseAppearance(raw: string | null): AppearanceChoice`: "`'system'` (key missing, unreadable, or any other value)"
    - `toColorScheme(choice)`: `system → 'unspecified'`, `light → 'light'`, `dark → 'dark'`
    - `loadAppearance(): Promise<AppearanceChoice>`: `AsyncStorage.getItem` → parse → `Appearance.setColorScheme(toColorScheme(choice))` → return the choice. A read error resolves to `'system'` (still applied) and never rejects.
    - `saveAppearance(choice): Promise<void>`: calls `Appearance.setColorScheme` **first**, then `AsyncStorage.setItem(APPEARANCE_KEY, choice)`. A write error is caught: `console.warn` only under `__DEV__`, never thrown.
    - It calls `Appearance.setColorScheme` through the `Appearance` object imported from `react-native`, so tests can spy on it.
  - **`useAppearance.ts`** exports:
    - `appearanceKey = ['appearance'] as const`
    - `useAppearance()`: a `useQuery` with `queryKey: appearanceKey`, `queryFn: loadAppearance`, `staleTime: Infinity`, `gcTime: Infinity`, `networkMode: 'always'`, `retry: false`
    - `useSetAppearance()`: a `useMutation` whose `onMutate` does `queryClient.setQueryData(appearanceKey, choice)` and whose `mutationFn` is `saveAppearance`. The cache value is never rolled back.
  - No Zustand, no context, no new dependency. Server `profiles.theme` is not read or written.
  - **Verify**: T003 green.
  - **Gate**: G-task (`tests/unit/settings/appearance.test.ts`).

- [X] T003 [US2] Write `tests/unit/settings/appearance.test.ts` (research R11, SC-007). It uses the global AsyncStorage mock from `tests/setup.ts` and `jest.spyOn(Appearance, 'setColorScheme')`. Reset only the specific mocks, not `jest.resetAllMocks()` (cerebrum). Cases:
  - (a) `parseAppearance` of `null`, `''`, `'auto'` and `'DARK'` gives `'system'`; `'system'`, `'light'` and `'dark'` stay as they are.
  - (b) `toColorScheme` maps all three values.
  - (c) `loadAppearance` with nothing stored returns `'system'` and calls `setColorScheme('unspecified')`, so it follows the phone.
  - (d) `loadAppearance` with `'dark'` stored returns `'dark'` and calls `setColorScheme('dark')`, a fixed mode. The same check runs for `'light'`.
  - (e) `loadAppearance` when `getItem` rejects resolves `'system'` and does not throw.
  - (f) `saveAppearance('dark')` calls `setColorScheme('dark')` **before** `setItem('nuqta.appearance', 'dark')`; assert the call order with `mock.invocationCallOrder`.
  - (g) `saveAppearance` when `setItem` rejects resolves, and `setColorScheme` was still called.
  - (h) A save followed by a load gives back the saved choice (restore).

  **Verify**: the suite passes. It must fail if T002's order or defaults change (check this once by flipping the order locally, then restore it). **Gate**: G-task (`tests/unit/settings/appearance.test.ts`).

- [X] T004 [US2] Add the start-up gate in `src/app/_layout.tsx` (research R3).
  - Inside `QueryClientProvider` and `SafeAreaProvider`, wrap the existing `<View style={{ flex: 1, direction: i18n.dir() }}><Slot /></View>` in a small local component, `AppearanceGate`.
  - The gate calls `useAppearance()` and renders `null` while `isPending`, and the children once the query has settled. The query never errors, by T002.
  - `<StatusBar style="auto" />` stays as is.
  - Nothing else in the root layout changes.
  - **Verify**: G-task. Then, on the dev build:
    - Set the phone to light (`adb shell cmd uimode night no`).
    - Store `dark` through a temporary dev-only call to `saveAppearance('dark')`, removed afterwards. Grep `TEMP-` before finishing.
    - Force-stop and start the app. The first screen after the launch screen is dark, and the status bar icons are light.
    - Restore Automatic.
  - **Gate**: G-full.

**Checkpoint**: the appearance choice is stored, restored and applied at start. Nothing user-visible has changed yet when the key is unset.

---

## Phase 4: User Story 1b (+ US1 core) — Sync row moves into Settings (Priority: P1) — plan step 3

**Goal**: The sync indicator is shown only on Settings, as an always-shown `SettingsRow`, with today's texts, count forms, dialogs and tap actions. It now also shows the synced state. The Settings tab opens a real screen.

**Independent Test**: In each state (synced, pending, syncing, attention), the four tabs show no strip and the Settings tab shows the row. Tapping the row does what tapping the strip did before. `syncIndicator.test.ts` and `placement.test.ts` are green.

- [X] T005 [P] [US1b] Add two icons to the registry in `src/design-system/Icon.tsx` (research R8):
  - `palette` from `@solar-icons/react-native/broken/palette`
  - `cloudCheck` from `@solar-icons/react-native/broken/cloud-check`

  Use per-icon subpath imports only, no barrels (cerebrum 009). Follow the existing import and registry style, Broken only (no `bold`). Check the export names in `node_modules/@solar-icons/react-native/dist/icons/broken/palette.d.mts` and `cloud-check.d.mts`. **Verify**: tsc passes, and `IconName` includes both names. The Jest stubs map any `broken/*` path, so no mock edit is needed. **Gate**: G-task (`tests/integration/navigation/bottom-navigation.test.tsx`, as an Icon smoke test).

- [X] T006 [P] [US1b] Create `src/design-system/SettingsRow.tsx` following the contract §1 "`SettingsRow`" interface exactly.
  - **Props**: `icon`, `label`, `onPress?`, `value?`, `trailing?`, `warning?`, `progress?`, `accessibilityLabel?`.
  - **Visual**:
    - min height 44, padding `spacing.space4`, gap `spacing.space3`;
    - icon size `icon.size - spacing.space1`, colour `colors.textSecondary`, or `colors.warning` when `warning`;
    - label in `colors.textPrimary`, `typography.bodyStrong` size, medium weight, `numberOfLines={2}`, `fontFamily`;
    - label column `flex: 1` with `alignItems: 'flex-start'`;
    - at the end, exactly one of: a chevron (`chevronLeft` when `i18n.dir() === 'rtl'`, else `chevronRight`; `colors.textMuted`; size `icon.size - spacing.space2`), shown only when `onPress`; the `value` text (`colors.textMuted`, caption size, `writingDirection: 'ltr'`); or the `trailing` node in a `flexShrink: 1` wrapper.
  - **Pressed** background: `colors.surfaceSubtle`.
  - **Progress** (0–100, clamped): a 3 px bar along the bottom edge, copied from today's `SyncStatusBar` — track `borderStrong`, fill `focus`, `testID="sync-progress-bar"`, `importantForAccessibility="no"`.
  - **Accessibility**: role `button` when `onPress`, else `text`; `disabled={!onPress}`; `accessibilityLabel` = prop ?? (`value` ? `${label}, ${value}` : `label`).
  - No new colours or fonts. Add a doc comment pointing to DESIGN.md §35 and contract §1.
  - **Verify**: tsc and eslint pass. Rendered coverage comes in T009 and T014.
  - **Gate**: G-task.

- [X] T007 [P] [US1b] Add `status.synced` to `src/i18n/locales/ar/sync.json` ("كل تعديلاتك متزامنة") and `src/i18n/locales/en/sync.json` ("All changes synced"), inside the existing `status` object. Keep the files' existing line endings and indentation. **Verify**: the JSON parses (`node -e "require('./src/i18n/locales/ar/sync.json')"` and the same for en), and no other key changes (`git diff` shows exactly 2 added lines). **Gate**: G-task (`tests/unit/sync/syncIndicator.test.ts`).

- [X] T008 [US1b] **Atomic move (safety rule).** Depends on T005–T007. All of the following steps happen in this one task, and nothing is left half-done between them:
  1. **`src/features/sync/SyncStatusIndicator.tsx`**:
     - Change `VIEW`'s type to `Record<SyncIndicatorState, …>` and add `synced: { key: 'status.synced', icon: 'cloudCheck' }`.
     - The text expression keeps today's branches and adds `synced` → `t('status.synced')`. The `countedSyncKey` use and the keys for the other states are unchanged.
     - Remove the `if (view === null || text === null) return null` path: every state renders.
     - The `hiddenPending` rule stays and now maps to the rendered synced row.
     - Render a `FormGroup`, with no section title, containing `<SettingsRow icon text→label accessibilityLabel warning progress onPress />`, using the same values that went to `SyncStatusBar` before.
     - The four `Dialog`s, `onPress` mapping (`indicatorAction`), static syncing label and `nextSyncAnnouncement` effect are unchanged.
     - Update the doc comment: the row now sits only on Settings.
  2. **Remove the indicator from the four tabs**: delete the `SyncStatusIndicator` import and the `<SyncStatusIndicator />` element in `src/app/(app)/(tabs)/index.tsx`, `persons.tsx`, `transactions.tsx` and `occasions.tsx`. Remove "sync indicator" from the Home doc comment. Nothing else in those files changes, and the per-record badges stay.
  3. **Create `src/app/(app)/(tabs)/settings.tsx`** (minimal for now, completed in T012):
     - A `View` with `colors.background` and `flex: 1`.
     - `AppHeader variant="root"` with `title={t('common:nav.settings')}`, no leading icon, no subtitle, and `trailing={<HeaderIconAction icon="account" accessibilityLabel={t('home:header.account')} onPress={() => router.push('/(app)/account' as Href)} />}`.
     - A `ScrollView` with `contentContainerStyle` padding `spacing.space4` and gap `spacing.space6`, whose first child is `<SyncStatusIndicator />`.
  4. **`src/app/(app)/(tabs)/_layout.tsx`**:
     - Add `settings: 'settings'` to `tabNames` and `<Tabs.Screen name="settings" />` after `transactions`.
     - Delete `comingSoonTabs`, the `comingSoon` mapping, the coming-soon `Toast` and its wrapper, the `useTimedFlag` call, and imports that are now unused (`Toast`, `useTimedFlag`, and `useTranslation`/`StyleSheet` if unused).
     - Pass `tabs={routed}`.
     - Do **not** edit `src/design-system/BottomNavigation.tsx`.
  5. **Delete `src/design-system/SyncStatusBar.tsx`**. Grep `src/` and `tests/` for `SyncStatusBar`; zero references may remain, except in docs and specs.
  6. **Update `tests/unit/sync/syncIndicator.test.ts`** so the suite stays green:
     - The two `expect(tree.toJSON()).toBeNull()` checks (now about lines 260 and 424) change to assert that the synced row renders the text "كل تعديلاتك متزامنة" and that no node has `accessibilityRole === 'button'`.
     - The test's `react-native` / `expo-router` mocks are kept.

  **Verify**:
  - `grep -rn "SyncStatusIndicator" src/app` matches only `settings.tsx`.
  - `grep -rn "SyncStatusBar" src tests` returns nothing.
  - `syncIndicator.test.ts` and `bottom-navigation.test.tsx` are green.
  - On the dev build: tapping the Settings tab opens the screen (Bold gear, no toast), and the sync row shows under the header.

  **Gate**: G-full.

- [X] T009 [P] [US1b] Extend `tests/unit/sync/syncIndicator.test.ts` with rendered-state and tap tests (research R11, SC-009). Mock `useSyncStatus` with `jest.spyOn` as the existing milestone test does, and use a QueryClient with `gcTime: Infinity` that you clear after each test. Assert on host nodes by props, not `findAllByType(Pressable)` (cerebrum).
  - (a) **Synced**: text AR "كل تعديلاتك متزامنة" (and EN through an `en` i18n instance, as the existing copy test does), the Solar stub `broken/CloudCheck…` host element is present, there is no chevron stub, and role is `text`.
  - (b) `offline_pending` / `waiting` with `n: 0` render the synced row.
  - (c) Each state's icon stub: `cloudOff`, `clock`, `refresh`, `alert`, `login`, `clock`, `cloudOff`.
  - (d) The icon colour is `warning` only for `attention`.
  - (e) A chevron shows only for states where `indicatorAction` is not null.
  - (f) Pressing the row:
    - `attention` → `router.push('/sync-issues')`;
    - `offline_pending` → the foreground `Dialog` becomes visible with `status.foregroundOnlyInfo`;
    - `sign_in_required` → the sign-in `Dialog` becomes visible;
    - `deletion_pending` → `checkDeletion` is called (mock `./useDeletionCheck`);
    - `account_deleted` → `useDeletionNotices.getState().set` is called with `{ confirmed: true }`;
    - `syncing` / `synced` → there is no button to press.
  - (g) The attention two-form copy for counts 1, 2, 3, 10 and 11 in AR and EN, via `countedSyncKey('status.attention', …)`. The pending forms are already covered.

  **Verify**: the suite is green, and (f) fails if `indicatorAction` mapping changes. **Gate**: G-task (`tests/unit/sync/syncIndicator.test.ts`).

- [X] T010 [P] [US1b] Write `tests/unit/settings/placement.test.ts`: a source-level check, following the RB-1b source-test precedent. Read the files with `fs.readFileSync` and assert:
  - (a) `src/app/(app)/(tabs)/index.tsx`, `persons.tsx`, `transactions.tsx` and `occasions.tsx` contain no `SyncStatusIndicator` (FR-004, SC-008).
  - (b) `src/app/(app)/(tabs)/settings.tsx` contains `<SyncStatusIndicator />`.
  - (c) `src/app/(app)/(tabs)/_layout.tsx` contains `name="settings"` and does not contain `comingSoon` (FR-001).
  - (d) `src/design-system/SyncStatusBar.tsx` does not exist.

  **Verify**: the suite is green, and it fails if the indicator import is put back into any tab (check this once locally, then revert). **Gate**: G-task (`tests/unit/settings/placement.test.ts`).

**Checkpoint (phase end)**: run G-full. The sync row is on Settings only, and the strip look is gone everywhere.

---

## Phase 5: User Stories 1, 2, 3 — Settings rows, appearance control, About (P1/P2) — plan step 4

**Goal**: Settings shows the full layout from contract §1: sync row, الحساب, التفضيلات (المظهر), عن التطبيق (عن نُقْطَة, الإصدار). The appearance control works live, and About shows the credit.

**Independent Test**: `tests/integration/settings/settings-screen.test.tsx` is green. On the dev build: Account row → Account screen; Dark → the whole app is dark at once; Version shows "0.1.0"; About shows the credit; Back returns to Settings.

- [X] T011 [P] [US1] Create `src/i18n/locales/ar/settings.json` and `src/i18n/locales/en/settings.json` with exactly the keys and values of contract §6 (owner-approved, including "About Nuqta"):
  - `sections.account`, `sections.preferences`, `sections.about`
  - `rows.account`, `rows.appearance`, `rows.about`, `rows.version`
  - `appearance.system`, `appearance.light`, `appearance.dark`
  - `about.title`, `about.back`, `about.creditsHeading`, `about.credit`

  `about.credit` is identical in both files: `Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.`

  Register the namespace in `src/i18n/index.ts`: import both files, add `'settings'` to `ns`, and add `settings:` under `ar` and `en`. **Verify**: tsc passes (resolveJsonModule), and both JSON files have the same key set (check with a quick `node -e` key diff). **Gate**: G-task.

- [X] T012 [US1] [US2] [US3] Complete `src/app/(app)/(tabs)/settings.tsx` per contract §1–§2. Depends on T002, T008 and T011.
  - Under `<SyncStatusIndicator />`, add three sections. Each section is a local `sectionTitle` `Text` with these styles: caption size, `typography.caption.lineHeight`, weight `'600'`, `colors.textMuted`, `fontFamily`, `marginBottom: spacing.space2`, `paddingHorizontal: spacing.space2`, inside a start-aligned column. The title is followed by one `FormGroup`.
  - **الحساب** (`settings:sections.account`): `SettingsRow icon="account" label=t('settings:rows.account') onPress → router.push('/(app)/account' as Href)`.
  - **التفضيلات** (`settings:sections.preferences`): `SettingsRow icon="palette" label=t('settings:rows.appearance')`, whose `trailing` is a `SegmentedControl<AppearanceChoice>` with:
    - options `[system, light, dark]`, labels `settings:appearance.*`;
    - `selected={useAppearance().data ?? 'system'}`;
    - `onSelect={(c) => setAppearance.mutate(c)}`, where `setAppearance = useSetAppearance()`;
    - `accessibilityLabel={t('settings:rows.appearance')}`.
  - **عن التطبيق** (`settings:sections.about`): `SettingsRow icon="book" label=t('settings:rows.about') onPress → router.push('/(app)/about' as Href)`, then `SettingsRow icon="info" label=t('settings:rows.version') value={Constants.expoConfig?.version ?? ''}` with no `onPress` (`import Constants from 'expo-constants'`).
  - No other rows or sections. The screen holds no logic beyond hook calls (constitution VIII).
  - **Verify**: T014 green. On the dev build, all rows render in light and dark, and tapping Dark switches the app at once.
  - **Gate**: G-task (`tests/integration/settings/settings-screen.test.tsx` once T014 exists; otherwise tsc and lint).

- [X] T013 [P] [US3] Create `src/app/(app)/about.tsx` per contract §4. It is pushed on the `(app)` stack, with no tab bar.
  - **Header**: `AppHeader` default variant, `title={t('settings:about.title')}`, `onBack={() => router.back()}`, `backAccessibilityLabel={t('settings:about.back')}`.
  - **Body** (padding `spacing.space6`, gap `spacing.space3`, start-aligned column):
    - the app name `t('home:header.title')` in title typography, `textPrimary`;
    - the heading `t('settings:about.creditsHeading')` in `bodyStrong`, `textSecondary`, `accessibilityRole="header"`;
    - the credit `t('settings:about.credit')` in `body`, `textPrimary`, inside a `View` with `style={{ direction: 'ltr', alignSelf: 'stretch' }}`.
  - Every text style uses `fontFamily`. Nothing else on the screen (FR-015).
  - **Verify**: T014 green. On the dev build, the credit reads left to right in Arabic, and Back returns to Settings.
  - **Gate**: G-task.

- [X] T014 [US1] Write `tests/integration/settings/settings-screen.test.tsx`. Depends on T012 and T013.
  - **Setup**: react-test-renderer with a real i18n instance (app `@/i18n`). Mock `expo-router` (`useRouter` returning `push` and `back` jest.fns) and `@/services/auth/supabaseClient` (cerebrum). Spy `useSyncStatus` to `{ state: 'synced', n: 0 }`. Use a QueryClient with `gcTime: Infinity` for queries and mutations, and call `qc.clear()` in afterEach. Use the AsyncStorage mock and spy `Appearance.setColorScheme`.
  - **Settings cases**:
    - (a) The order of visible texts: synced text, then "الحساب", "الحساب والملف الشخصي", "التفضيلات", "المظهر", "تلقائي", "فاتح", "داكن", "عن التطبيق", "عن نُقْطَة", "الإصدار", and the version.
    - (b) None of these appear: "اللغة", "النسخ الاحتياطي", "استعادة البيانات", "تصدير البيانات", "سياسة الخصوصية", "حذف الحساب", "الدعم", "قريباً" (FR-005).
    - (c) Pressing the Account row and the header account button each call `push('/(app)/account')`.
    - (d) The About row calls `push('/(app)/about')`.
    - (e) The Version row shows `require('../../../app.json').expo.version` and has role `text`. If jest-expo's `expo-constants` mock lacks `expoConfig.version`, mock `expo-constants` in this file with `{ expoConfig: { version: <app.json version> } }`.
    - (f) With `nuqta.appearance` stored as `'light'`, the "فاتح" radio has `accessibilityState.checked === true`. With nothing stored, "تلقائي" is checked.
    - (g) Pressing "داكن" calls `setColorScheme('dark')` and `AsyncStorage.setItem('nuqta.appearance', 'dark')`, and "داكن" becomes checked.
  - **About cases**:
    - (h) It shows "نُقْطَة", "حقوق الأيقونات" and exactly `Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.`
    - (i) Back calls `router.back()`.
    - (j) `ar/settings.json` and `en/settings.json` `about.credit` both equal the FR-014 line, and `en` `rows.about` = "About Nuqta".
  - **Verify**: the suite is green and does not hang (mutation `gcTime`). **Gate**: G-task (`tests/integration/settings/settings-screen.test.tsx`).

**Checkpoint (phase end)**: run G-full.

---

## Phase 6: Polish & cross-cutting — plan step 5

- [X] T015 Final automated gates and bookkeeping. **First**, run `npm run typecheck`, `npm run lint` and the full `npm test`. If a known flaky timeout appears (buglog: `edit-screen.test.tsx` under load), rerun that one suite alone before calling it a failure.

  **Then**, write the numbers under "Evidence" below, compared with T001.

  **Then**, run these greps:
  - `src/` has no `comingSoonTabs` and no `SyncStatusBar`;
  - every Solar import is still only in `Icon.tsx`;
  - `app.json` is unchanged (`git diff --stat app.json` is empty);
  - there are no `TEMP-` markers.

  **Finally**, update `.wolf/STATUS.md` (current quest: implemented, phone pass pending) and record learnings in `.wolf/cerebrum.md` and bugs in `.wolf/buglog.json`.

  **Verify**: all numbers are recorded, with 0 failed. **Gate**: G-full.

- [ ] T016 Full phone pass per [quickstart.md](quickstart.md) §0–§5 on the **DEV build** on phone `<serial>` (owner preference). Build it with `android/gradlew -p android assembleDebug`, then `adb -s <serial> install -r …/app-debug.apk`, then start your own Metro on a free port and run `adb reverse` (never reuse or kill other sessions' Metro).
  - Run quickstart §2 (appearance 2.1–2.8), §3 (sync row 3.1–3.7) and §4 (Settings, About, Version 4.1–4.8).
  - In 4.8 the owner judges the Solar Broken `palette` and `cloud-check` drawings.
  - Tap only by label from a fresh uiautomator dump, and refuse destructive labels (cerebrum).
  - Leave "Tester 005" intact and write no seed data without the owner's OK.
  - Save screenshots in `D:/Android/nuqta-010-evidence/` (move earlier evidence to `old/`, never delete it).
  - Mark each quickstart row PASS / FAIL with its evidence file under "Evidence" below.
  - Any FAIL is logged in `.wolf/buglog.json` and reported to the owner. A failing live switch (research R1 risk) goes back to the owner as a plan change and is not worked around silently.
  - Finish by leaving the phone in Automatic.
  - **Gate**: every quickstart row PASS, or a FAIL that the owner has accepted.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1 (T001)**: no dependencies.
- **Phase 3 (T002–T004)**: after T001. T003 can be written alongside T002, and both must pass before T004.
- **Phase 4 (T005–T010)**: after Phase 3, following plan order. T005, T006 and T007 can run in parallel. **T008 needs T005, T006 and T007** and is atomic. T009 and T010 come after T008 and can run in parallel.
- **Phase 5 (T011–T014)**: after Phase 4. T011 and T013 can run in parallel (T013 needs T011's keys at runtime, but the files are separate; finish T011 first if you work alone). T012 needs T002, T008 and T011. T014 needs T012 and T013.
- **Phase 6**: T015 after everything; T016 last.

### Story view

- **US2 (appearance)**: logic and gate in Phase 3; the control in T012.
- **US1b (sync row)**: Phase 4, complete there.
- **US1 (open Settings)**: the screen and tab in T008; rows in T012.
- **US3 (Version, About)**: T012 and T013.

### Safety rule placement

The indicator is removed from the tabs, rendered on Settings, switched to `SettingsRow`, and `SyncStatusBar` is deleted, all inside **T008**. No task boundary ever leaves it on zero screens or in the strip look on a tab. To do that, T008 also creates the minimal Settings route and turns on the tab (see Notes).

---

## Parallel Examples

```text
# Phase 4, before the atomic move:
T005 Icon registry (palette, cloudCheck)        src/design-system/Icon.tsx
T006 SettingsRow                                 src/design-system/SettingsRow.tsx
T007 sync:status.synced                          src/i18n/locales/{ar,en}/sync.json

# Phase 4, after T008:
T009 syncIndicator.test.ts state + tap tests
T010 placement.test.ts

# Phase 5:
T011 settings locales + i18n registration
T013 About screen
```

---

## Implementation Strategy

- **MVP**: Phases 1–4. The Settings tab is real and the sync row has moved, with nothing lost; the appearance logic is in place but has no control yet.
- **Increment 2**: Phase 5. Full Settings with appearance control, Version and About (the credit obligation from 009).
- **Close**: Phase 6. Gates and the phone pass. A commit or PR happens only on the owner's explicit request (constitution X).

---

## Notes

- **One adjustment to plan step 3/4, made to honour the safety rule**: plan step 3 removes the indicator from the tabs, and plan step 4 creates the Settings route. Done literally, the indicator would sit on zero screens between the two steps. T008 therefore also creates the minimal Settings route (header + sync row) and turns on the Settings tab. These are the tab-layout and route parts of plan step 4. The rows, About and locales stay in Phase 5 (T011–T013). The order of everything else is unchanged.
- `BottomNavigation.tsx`, `app.json` (including `android.versionCode`), the server `profiles.theme` field and `useSyncStatus.ts` are not edited by any task.
- [P] means different files and no dependency on an unfinished task.

---

## Evidence

_(filled by T001, T015, T016)_

### T001 baseline (2026-12-09, `feature/010-settings-screen`, before any 010 code)

- `npm run typecheck`: 0 errors. `npm run lint`: 0 errors.
- `npm test`: 114 suites passed / 5 skipped; **929 passed / 59 skipped / 0 failed** (= the 009 baseline, no difference).

### Gate runs during implementation

| After | typecheck | lint | Full `npm test` (passed / skipped / failed) |
|---|---|---|---|
| T004 (Phase 3) | 0 | 0 | 938 / 59 / 0 (+9 `appearance.test.ts`) |
| T008 | 0 | 0 | 938 / 59 / 0 (`syncIndicator.test.ts` 2 `toBeNull` checks rewritten in place) |
| Phase 4 end | 0 | 0 | 964 / 59 / 0 (+19 T009 cases, +7 `placement.test.ts`) |
| T015 (final) | 0 | 0 | **974 / 59 / 0** (+10 `settings-screen.test.tsx`); 117 suites passed / 5 skipped |

Also clean: the 010 test files typecheck with a scratch tsconfig (repo `tsc` covers `src` only); prettier on every new file. Pre-existing prettier diffs in untouched lines of `Icon.tsx`, `SyncStatusIndicator.tsx`, `syncIndicator.test.ts` and `icon.test.tsx` were left as they were.

Mutation checks (each run once, then restored): flipping `saveAppearance` order → 2 appearance cases red; `indicatorAction('attention')` → `'foreground'` → 2 sync-row tap cases red; the indicator import put back into `persons.tsx` → `placement.test.ts` red.

### T015 greps

- `src/`: no `comingSoonTabs`, no `SyncStatusBar` (also none in `tests/`).
- `@solar-icons` is imported only in `src/design-system/Icon.tsx`.
- `git diff --stat app.json`: empty.
- No `TEMP-` markers in `src/` or `tests/`.

### Notes from implementation

- **Sync row tap on "synced"**: `SyncStatusIndicator` worked out the tap from the raw `state`, so pending/waiting with 0 left (shown as the synced row) still had a chevron and opened the foreground dialog. Before 010 that row was hidden, so nobody saw it. It now uses `effectiveState`, so synced has no tap and no chevron (contract §3). `indicatorAction` itself is unchanged. T009 (b) caught this.
- `useSetAppearance` also sets `networkMode: 'always'`; with TanStack's default (`online`) the save would pause while offline (FR-009).
- `tests/unit/design-system/icon.test.tsx` pins the registry names: updated 41 → 43 (`palette`, `cloudCheck`).
- The Settings About section passes its two rows as an array, not a fragment: `FormGroup` draws dividers only between direct children.
- `settings-screen.test.tsx` mocks `expo-constants` (jest-expo's mock has no `expoConfig.version`) and waits one `setTimeout(0)` after render and after a tap (TanStack notifies observers on a timer).
- Left in place, unused: `common:nav.comingSoonToast` and the `comingSoon` prop of `BottomNavigation` (plan: `BottomNavigation.tsx` untouched).
- Device checks inside T004, T008, T012 and T013 ("on the dev build") were not run; they are part of the T016 phone pass.

### Owner changes after T015 (2026-12-09, same session)

1. **Sync row visibility** (replaces "always shown"): the row shows only while there is something to say (pending, syncing, problem states). Once the state turns synced, the synced row ("كل تعديلاتك متزامنة", cloud-check) stays for `SYNCED_FLASH_MS` = 2000 ms (`src/features/sync/SyncStatusIndicator.tsx`), then the row goes away. Opening Settings already synced = no row. Spec FR-004b/c, US1/US1b scenarios, edge cases, SC-008 and contract §3 updated. Tests: `syncIndicator.test.ts` uses fake timers (open-synced no row; flash 1999 ms shown / 2000 ms gone; EN; n→0 drain; restart on a new sync; problem states persist).
2. **All export rows** (replaces FR-005/FR-012/FR-013 "not shown"): اللغة, النسخ الاحتياطي (Switch, always off), استعادة البيانات, تصدير البيانات, سياسة الخصوصية, الدعم والمساعدة show the toast "لسه هيتعمل" / "Coming soon" (`settings:comingSoon`, `useTimedFlag` 3 s) and do nothing else; حذف الحساب is red (`SettingsRow destructive`) and runs the Account screen's `useDeleteAccount` + Dialog. 7 new Solar Broken icons (global, cloud-upload, history, download-minimalistic, shield, trash-bin-trash, headphones-round) → registry 50; owner judges on the phone. Spec rows table, Q1/Q2 notes, FR-005/012/013, SC-002, US1 scenario 5–6, edge cases and contract §1/§6 updated.

3. **Phone-found layout bug (bug-149)**: the appearance control collapsed to an empty pill on the device (since T012; invisible to Jest). First fix (`trailingFill`, slot flex:1) replaced by the owner's "match the export" pass: `SegmentedControl size="compact"` (opt-in, export values: segment 10 px side padding, 4 px top/bottom, 13 sp text, 8 px pill in a 4 px-padded 12 px track; default size unchanged for Persons/Transactions/TransactionForm) and `SettingsRow` laying out label + trailing element in a wrapping line: the control keeps its width and drops under the label at large font sizes instead of squeezing (checked on phone at font scale 2.0).

Gates after all three: typecheck 0, lint 0, full Jest **988 passed / 59 skipped / 0 failed** (117 suites).

4. **About text** (owner change): four paragraphs `settings:about.p1`–`p4` between the app name and the credit; About body scrolls. FR-015, contract §4, test (h2). Jest 989/59/0.

### T016 phone pass, agent-run over adb (2026-12-09) — evidence `D:/Android/nuqta-010-evidence/t016/`

Pass: 4.1 Settings from the tab, light + dark; 2.2/2.3 داكن with phone light and فاتح with phone dark on all 5 tabs + About; 2.5 تلقائي follows the phone; 3.2 open-synced = no row; 3.4 pending row offline ("لسه في 1 تغيير محتاج مزامنة"); 3.5 syncing 99 % + bar, then synced row 1.6–2.4 s, then gone; six unbuilt rows → "لسه هيتعمل", nothing navigates, backup stays off; حذف الحساب → Account confirmation (cancelled); 4.4 Version 0.1.0 read-only; 4.5 About text + LTR credit; 4.6 Settings/About at font scale 2.0.
Fixed in the pass: tab bar at font 2.0 pushed the Settings tab off-screen → `BottomNavigation` label `maxFontSizeMultiplier` 1.3 + one line; backup Switch thumb invisible in dark (`surface` = row colour) → `textMuted`. Gates 989/59/0.
2.6 cold start failed first (the window behind the app followed the phone theme until JS applied the choice; no splash hold existed). **Fixed 2026-12-10** with the owner-approved `expo-splash-screen ~57.0.12`: splash held from module load until the first layout after `AppearanceGate`; splash colours from the tokens via `app.config.ts` + `src/design-system/palette.ts`; prebuild + new DEV build. Re-checked both directions (phone dark + فاتح, phone light + داكن): splash in the phone's mode, fade, then only the chosen mode — `t016/before-after-cold-start.png`, frames in `t016/cold/`. Gates 989/59/0.
Not checked from here: 2.7 sign-out/in, 2.8/3.7 TalkBack, 3.6 blocked change, 4.8 icon drawings (owner), English pass.

### TalkBack, English pass and icon alignment (2026-12-10)

- **TalkBack** (accessibility tree, phone <serial>): rows with `onPress` = Button + label; radios تلقائي/فاتح/داكن = RadioButton with checked state; Switch labelled النسخ الاحتياطي with checked state. **Finding**: read-only rows (المظهر, النسخ الاحتياطي, الإصدار) are exposed `enabled=false` (from `disabled={!onPress}`), so TalkBack says "disabled". Not fixed. Accessibility settings restored to baseline. Files: `D:/Android/nuqta-010-evidence/t016/talkback/`.
- **English** (temporary `appLanguage = 'en'`, reverted, sha256 checked): Settings, About and the tab bar in light/dark at font 1.0/2.0. LTR layout, chevrons point right, About back chevron points left, credit line and Version LTR, no truncation. Files: `D:/Android/nuqta-010-evidence/t016/english/`.
- **Icon alignment** (`SettingsRow`): one-line rows lift icon + chevron by `fontSize × fontScale × ICON_OPTICAL_LIFT_EM` (Tajawal 0.19 measured, owner set 0.16; system font 0); wrapped rows stay centred on the row. Arabic icon − text-body: before +8 to +11.5 px, 0.19 −0.5 to +1, 0.16 +0.5 to +2.5. English at 0: −1 to +0.5 (Backup +2, cloud shape). Files: `align-before-after-ar-dark-1.png`, `english/align-after-en-sheet.png`.
- Gates: tsc 0, test tsc 0, lint 0, Prettier clean on SettingsRow.tsx, Jest 989 passed / 59 skipped / 0 failed.
- **Owner changes (2026-12-10)**: Appearance icon → Solar Broken `palette-2`; Backup → `archive-up-minimalistic`; Export → `archive-down-minimalistic` (registry names `palette`/`backup`/`download` kept). English automatic option = "System". Appearance row label and option labels at design size (`allowFontScaling={false}`) so the row stays on one line at font 2.0; on Android `maxFontSizeMultiplier` caps the font but not the line height, so it was not enough. Icon − text body, Arabic dark: Appearance +1.5 at 1.0 and 2.0; Backup +3/+4, Export +2/+4 (Restore, unchanged, +2.5/+4.5). English Appearance −0.5 in light and dark at 1.0 and 2.0. Files: `t016/appearance-row-sheet.png`, `t016/icons-ar-zoom.png`. Gates: tsc 0, lint 0, Prettier clean, Jest 989/59/0.
