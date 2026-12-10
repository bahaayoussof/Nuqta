# Research: 010 Settings Screen

**Date**: 2026-12-09 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

Each item: what was chosen, why, and what was rejected. File references are to the tree at
`origin/master` 12652b6.

---

## R1. Applying the appearance choice app-wide

**Decision**: Use React Native's own `Appearance.setColorScheme('light' | 'dark' | 'unspecified')`
(RN 0.86.3, `node_modules/react-native/Libraries/Utilities/Appearance.js`). No change to
`useColors`, `useElevationScheme` or `<StatusBar style="auto" />`.

**Why**:

- Every themed pixel already goes through `useColorScheme()` (`src/design-system/tokens.ts:292-301`),
  and `expo-status-bar`'s `style="auto"` follows the same scheme. `setColorScheme` overrides what
  `useColorScheme()` returns across the whole app, so all screens, sheets, dialogs (RN `Modal` reads
  `useColors` too), toasts and the status bar switch together without a restart (FR-008).
- On Android it calls `AppCompatDelegate.setDefaultNightMode(MODE_NIGHT_YES | NO | FOLLOW_SYSTEM)`
  (`AppearanceModule.kt:85-94`). `'unspecified'` = follow the phone, live (US2 #4); `light`/`dark`
  ignore the phone (US2 #3).
- `MainActivity` declares `uiMode` in `android:configChanges` (generated manifest), so the night-mode
  switch arrives as a configuration change and the activity is **not** recreated (no lost input, no
  remount).
- `app.json` already has `"userInterfaceStyle": "automatic"`, which the DayNight theme needs.
- The JS side updates its cached scheme synchronously inside `setColorScheme`, so the first React
  frame after the call already uses the chosen mode.

**Rejected**:

- *A JS-side preference read inside `useColors` (Zustand or context) plus an explicit
  `StatusBar style`.* Works, but touches the token hook every component uses, needs the status bar
  wired by hand, and leaves native surfaces on the phone's mode. More code for the same result.
- *Using the server `profiles.theme` field.* Excluded by the owner (FR-009, Clarifications).

**Risk (checked on the phone, quickstart §2)**: `setDefaultNightMode` is process-wide and not
persisted by Android, so the app must re-apply it on every start (R2). If a live switch fails to
reach `useColorScheme()` on the phone, the fallback is the rejected JS-side approach above; that
would come back to the owner as a plan change, not be done silently.

---

## R2. Where the choice is stored on the device

**Decision**: AsyncStorage (`@react-native-async-storage/async-storage`, already a direct
dependency), key **`nuqta.appearance`**, value `'system' | 'light' | 'dark'`. A missing or unknown
value reads as `'system'`.

**Why**:

- AsyncStorage already holds the app's other device-level keys (`nuqta.activeLocalAccount`,
  `nuqta.lockedStores`, `nuqta.pendingStoreRemoval`, `src/services/local/accountStore.ts:778-880`)
  and is not tied to an account. That gives FR-009 for free: survives restarts, offline, sign-out
  and account switches; gone on reinstall (`android.allowBackup: false`, so no cloud restore brings
  it back → a new phone starts on Automatic, as the owner chose).
- The global AsyncStorage Jest mock is already set up in `tests/setup.ts`.
- **No new dependency is needed.**

**Rejected**:

- *The per-account SQLite store.* Account-scoped; the choice would change on account switch and
  would not exist before sign-in (Welcome screen). Wrong owner for a device setting.
- *`expo-secure-store`.* Not installed (would be a new dependency) and meant for secrets.
- *`expo-file-system` file.* Possible, but more code than one AsyncStorage key.

---

## R3. Applying the stored choice before the first screen (no flash)

**Decision**: The root layout (`src/app/_layout.tsx`) renders a small gate inside the
`QueryClientProvider`: it runs the appearance query (read key → `setColorScheme`) and renders
`<Slot />` only once that query has settled. Until then it renders nothing, so the native launch
screen stays up. The query never fails: a read error resolves to `'system'`.

**Why**: One AsyncStorage read is milliseconds; the user sees the platform launch screen (allowed by
FR-009) and then the first screen already in the chosen mode. It covers every route group
(Welcome, sign-in, session check, blocked store, tabs) because the gate sits above all of them.

**Rejected**: *Applying it in a `useEffect` without a gate* — the first frame would draw in the
phone's mode and then switch (the flash FR-009 forbids). *A native config plugin that reads the
choice in `MainActivity.onCreate`* — native code for a few-ms gain; CNG plugin upkeep.

**Correction (T016, 2026-12-10, owner-approved dependency)**: "renders nothing, so the native
launch screen stays up" was false — nothing held the Android splash, so between splash and first
frame the window showed the phone's mode (dark frames with phone dark + فاتح). Fix:
`expo-splash-screen ~57.0.12`. `_layout.tsx` calls `SplashScreen.preventAutoHideAsync()` at module
load and `SplashScreen.hide()` on the first layout of the view rendered after the gate. Splash
colours come from the tokens (`colorsLight.background` / `colorsDark.background`) via
`app.config.ts`, which reads them from `src/design-system/palette.ts` (palettes moved there with no
imports; `tokens.ts` re-exports). The splash itself is drawn by Android before any app code, so it
always follows the phone's mode; FR-009's "beyond the platform's own launch screen" covers that.

---

## R4. Who owns the appearance state in JS

**Decision**: TanStack Query: query key `['appearance']` (`staleTime: Infinity`,
`networkMode: 'always'`) whose `queryFn` reads the key and applies the scheme; a mutation that
applies the scheme and writes the cache **first**, then saves. A failed save is caught inside the
`mutationFn` (logged in `__DEV__`, not thrown), so the screen keeps the picked mode for the session
and the last saved value is used at the next start (spec edge case). Nothing reaches
`handleBackendError`.

**Why**: Constitution VIII and Architecture Layering: TanStack owns query/mutation lifecycles
"whether the source is the local store or Supabase"; Zustand is only for transient UI state, and a
saved preference is not transient. The root gate and Settings share one cached value with no extra
store.

**Rejected**: *A Zustand store* — would hold persisted data (against the constitution's Zustand
rule). *React context* — a new provider for one value that TanStack already caches.

---

## R5. The sync row: building it from today's `SyncStatusIndicator`

**Decision**:

1. **What moves out**: the `<SyncStatusIndicator />` line and its import leave
   `src/app/(app)/(tabs)/index.tsx`, `persons.tsx`, `transactions.tsx` and `occasions.tsx`.
   Nothing else in those screens changes (per-record badges stay, FR-004).
2. **What stays**: `src/features/sync/SyncStatusIndicator.tsx` stays the single owner of state →
   text/icon, the four dialogs, the tap actions and the screen-reader announcements, and
   `useSyncStatus.ts` is not changed at all (`syncIndicator`, `countedSyncKey`, `indicatorAction`,
   `nextSyncAnnouncement`, progress tracking). Settings renders it once, first, on its own surface
   (FR-004a).
3. **What changes inside `SyncStatusIndicator`**:
   - `VIEW` gains a `synced` entry: key `status.synced`, icon `cloudCheck` (new registry entry, R8).
   - It no longer returns `null` for synced. The existing `hiddenPending` rule (pending/waiting with
     `n <= 0` → synced) now *shows* the synced row instead of hiding (spec edge case
     "Pending count 0").
   - It renders the new shared `SettingsRow` (R6) instead of `SyncStatusBar`, inside its own
     `FormGroup`, passing the same `text`, `accessibilityLabel`, `icon`, `warning`, `progress` and
     `onPress` it passes today.
4. **Texts and plurals unchanged**: the text expression (lines 54-66) and `countedSyncKey` (Arabic
   `Few` for 3-10, English `One` for 1) are not touched. The one new text is
   `sync:status.synced` = "كل تعديلاتك متزامنة" / "All changes synced" (FR-004c). Its accessible
   label is the same text (the component already uses `text` as the label for every state except
   syncing).
5. **Tap actions unchanged**: `onPress` still comes from `indicatorAction(state)`, which returns
   `null` for `syncing` and `synced` → no action, no chevron, `text` role (FR-004d, US1b #6).
6. **Announcements unchanged**: `nextSyncAnnouncement` already treats `synced` as silent except
   after a run (100 %). Because the row only exists on Settings, announcements happen only while
   Settings is mounted (accepted by the spec's edge cases).

**Why**: Smallest change that keeps every existing string, count rule and tap action byte-for-byte.
All logic is already in pure, tested functions; only presentation and the synced case change.

**Rejected**:

- *Keep `SyncStatusBar` and add a `variant="row"` prop.* Two looks in one component, and the strip
  look would have no user left: dead code.
- *A new `SyncStatusRow` component next to the Settings rows.* A second row pattern beside
  `SettingsRow` (constitution V, FR-003).
- *Move the indicator into `src/features/settings/`.* Pure churn; it is still sync behaviour.

**Side effect, accepted**: the status query's progress tracking (`nextSyncProgress` inside
`useSyncStatus`'s `queryFn`) only runs while an indicator is mounted. Today four tabs mount one;
after 010 only Settings does (expo-router tabs mount on first visit and stay mounted). If Settings is
first opened mid-run, the percent starts from what is left at that moment, as it does today when a
tab mounts mid-run. No spec requirement depends on more.

---

## R6. Shared row for Settings: reuse vs new

**Decision**: One new design-system component, **`src/design-system/SettingsRow.tsx`**, and
**delete `src/design-system/SyncStatusBar.tsx`** (its only caller becomes `SettingsRow`). Net
design-system component count is unchanged.

`SettingsRow` = the export's row: start icon (decorative, `icon.size - spacing.space1`,
`textSecondary`, or `warning` when `warning`), label (`bodyStrong`-size medium text, up to 2 lines),
and at the end exactly one of: a chevron (only when `onPress`), a read-only `value` text, or a
`trailing` element (the appearance control). Optional `progress` draws the same 3 px bar along the
bottom edge that `SyncStatusBar` draws today (same `testID="sync-progress-bar"`). Pressable only
when `onPress`; role `button` with action, `text` without; `accessibilityLabel` defaults to the
label (plus value for the Version row). Minimum height 44; padding `space4` (export `p-4`).

**Reused unchanged**: `AppHeader` (`variant="root"` with `HeaderIconAction icon="account"`, as on
Home; `default` variant with back on About, as on Account), `HeaderIconAction`, `FormGroup` (one
grouped surface per section with dividers — all rows are mounted, so not `GroupedRow`, which is for
FlatList cells), `SegmentedControl` (already `radiogroup`/`radio` + `checked`, 44 dp segments →
FR-017), `Icon`, `Dialog` (inside `SyncStatusIndicator`), tokens.

**Rejected**: *`FormSelector` as the row* — it is a form field (icon well, caption label stacked
over a value), not the export's single-line settings row; bending it would change Transaction
Details and forms. *Building the rows inline in the screen* — the sync row must share the same look
from another file (FR-004a), so a shared component is required anyway.

Section titles use a local text style in the Settings screen, as every list screen does today
(`persons.tsx`, `transactions.tsx`, `index.tsx` `sectionTitle`); no new component.

---

## R7. App version in the Version row; Android version code

**Decision**: Read `Constants.expoConfig?.version` from **`expo-constants`** (already a direct
dependency, `~57.0.18`). Today it is `"0.1.0"` from `app.json`. Shown as-is, read-only, in an LTR
text so the digits read left-to-right in both languages (FR-010). Nothing in `app.json` changes.

**Why**: `expoConfig` is the configuration embedded in the build, the same value prebuild writes to
Android `versionName`. It needs no new dependency and no native rebuild.

**Rejected**: *`expo-application` `nativeApplicationVersion`* — not installed (new dependency) for
the same value. *Importing `app.json` into the bundle* — reads the source file rather than what the
build embedded, and pulls the whole config into JS.

**Android version code (parked question)**: `app.json` sets no `android.versionCode`, so prebuild
writes `1`, and every APK so far reports versionName 0.1.0 / versionCode 1 (cerebrum 2026-12-05).
010 **does not** add or raise either value: the spec says 010 changes no version and adds no rule
for raising it (FR-010, Clarifications), and the row shows the version name only. What that means,
for the owner's later call: the row cannot tell two builds apart (builds are still identified by
APK hash, as today), and a future Play Store upload will need a versionCode above 1. Suggested home
for that decision: a `chore/` branch or the release feature, not 010.

---

## R8. Icons

**Decision**: Rows use the 009 `Icon` registry. Existing names: `account` (Account row, as on the
header button), `book` (About), `info` (Version), `chevronLeft/Right` (row chevrons, mirrored by
`i18n.dir()`), plus the sync icons already in `VIEW`. **Two new registry entries**, Solar Broken,
imported only in `src/design-system/Icon.tsx` (the ESLint rule allows Solar nowhere else):
`palette` → `@solar-icons/react-native/broken/palette` (Appearance; export uses Material `palette`)
and `cloudCheck` → `.../broken/cloud-check` (synced state). Both files exist in the installed 2.8.0
package. Solar modules in the bundle go from 48 to 50 (009's ≤ 48 limit was a 009 gate, not a
standing rule). No new icon package (FR-018). The owner checks both drawings on the phone (cerebrum:
pick by drawing, not by name).

---

## R9. Strings and locales

**Decision**: A new `settings` namespace (`src/i18n/locales/{ar,en}/settings.json`, registered in
`src/i18n/index.ts`), plus one key in `sync.json` (`status.synced`). Reused keys:
`common:nav.settings` (screen title = tab label "الإعدادات"/"Settings"), `home:header.account`
(header account button label), `home:header.title` (app name "نُقْطَة" on About). Full key list in
[contracts/settings-ui.md](contracts/settings-ui.md).

The credit line is stored under `settings:about.credit` with the **identical** English text in both
files (FR-014: shown word for word, not translated). Keeping it in the locale files, not a code
constant, keeps "no hard-coded user-facing text" (FR-016) checkable in one place; a test asserts both
values equal the 009 FR-014 line.

No interpolation variable named `count` (cerebrum); no new count text at all.

**Rejected**: *Putting rows in `common.json`* — `common` holds cross-screen strings; a screen with
~15 keys gets its own namespace like every other screen.

---

## R10. Settings tab and routes

**Decision**:

- New route `src/app/(app)/(tabs)/settings.tsx`; tabs layout maps `settings: 'settings'` in
  `tabNames`, adds `<Tabs.Screen name="settings" />`, and drops `comingSoonTabs`, the coming-soon
  `Toast` and the `useTimedFlag` call from `TabBar` (FR-001). Order and labels come from
  `BottomNavigation`'s fixed `CANONICAL` list, so they cannot change.
- `BottomNavigation.tsx` itself is **not edited**: its `comingSoon` prop simply has no caller (no
  nav-bar work in 010). The `nav.comingSoon` / `nav.comingSoonToast` strings stay. Removing that
  now-unused prop is left as a later cleanup.
- New route `src/app/(app)/about.tsx` on the `(app)` stack, so it has no tab bar and Back returns to
  Settings (FR-014), like `account/index.tsx`.
- Account row and header button push `'/(app)/account'` exactly as Home does.

**Rejected**: *Deleting the `comingSoon` prop in the same change* — edits the shared nav component
and its test for no user-visible gain, and is close to the excluded nav-bar work.

---

## R11. Tests

**Decision** (runner: `jest-expo`, react-test-renderer, existing mocks; no new test libraries):

| File | Covers |
|---|---|
| `tests/unit/settings/appearance.test.ts` (new) | parse (null / unknown / each value → choice), choice → scheme (`system`→`unspecified`), load applies the stored value and defaults to Automatic, load with a storage read error → Automatic, save applies the scheme **before** writing, save with a write error does not throw and keeps the scheme applied, key name `nuqta.appearance`, Automatic follows phone (`unspecified`) vs Light/Dark fixed. SC-007. |
| `tests/unit/sync/syncIndicator.test.ts` (edit) | The two `toJSON()).toBeNull()` checks become "renders the synced row" (lines 260, 424). Added: synced text AR/EN, no button role, no chevron; pending with `n = 0` → synced row; each state's icon; `warning` only for attention; chevron only when there is an action; rendered taps → `router.push('/sync-issues')`, foreground dialog, sign-in dialog, `checkDeletion` called, `useDeletionNotices` set; attention two-form copy for 1, 2, 3, 10, 11 in both languages (pending is already covered). SC-009. |
| `tests/integration/settings/settings-screen.test.tsx` (new) | Settings renders in order: sync row (no section title), الحساب, التفضيلات, عن التطبيق; none of the dropped rows' labels appear; Account row and header button push `/(app)/account`; About row pushes `/(app)/about`; Version row shows `app.json`'s version and has no button role; appearance control shows the stored choice selected and tapping Dark calls `Appearance.setColorScheme('dark')` and saves. About screen: app name, "Icon credits" heading, exact credit line, Back calls `router.back()`. Both locales' `about.credit` equal the FR-014 line. |
| `tests/unit/settings/placement.test.ts` (new) | Source check (precedent: RB-1b source test): the four tab files no longer reference `SyncStatusIndicator`; the tabs layout has a `settings` screen and no `comingSoonTabs`. SC-008 automated half. |

Existing `tests/integration/navigation/bottom-navigation.test.tsx` passes its own props (it sets
`comingSoon` itself), so it stays green unchanged.

Gates: `tsc` 0, `eslint` 0, full Jest green against the 009 baseline (929 passed / 59 skipped) plus
the new tests. Phone checks (appearance live switch, cold start, status bar, mirrored rows) are in
[quickstart.md](quickstart.md); Jest is not proof of device behaviour (cerebrum).
