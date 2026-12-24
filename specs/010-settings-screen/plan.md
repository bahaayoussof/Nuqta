# Implementation Plan: Settings Screen

**Branch**: `feature/010-settings-screen` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/010-settings-screen/spec.md` (incl. Clarifications 2026-12-09)

## Summary

Turn the coming-soon Settings tab into a real screen (DESIGN.md §35, export
`specs/design/exports/settings_simplified/`): sync row first, then الحساب (Account), التفضيلات
(Appearance Automatic/Light/Dark), عن التطبيق (About, Version), plus a pushed About screen with the
CC BY 4.0 icon credit. The sync indicator leaves the four built tabs and lives only here, always
shown.

Technical approach, in one line each (details and rejected options in [research.md](research.md)):

- **Appearance**: RN's own `Appearance.setColorScheme`, saved in AsyncStorage key
  `nuqta.appearance`, applied by a root gate before the first screen, with the native splash held
  until then (`expo-splash-screen`, the one owner-approved new dependency, added in T016; R3
  correction). No change to `useColors` (R1–R4).
- **Sync row**: `SyncStatusIndicator` keeps all logic, texts, count rules, dialogs and tap actions.
  It now also renders `synced` (new text) and draws through a new shared `SettingsRow` instead of
  `SyncStatusBar`, which is deleted. It is removed from the four tabs (R5–R6).
- **Version**: `expo-constants` `expoConfig.version` ("0.1.0"). `app.json` and Android versionCode
  stay as they are (R7).
- **Strings**: new `settings` namespace in ar/en, plus `sync:status.synced` (R9).

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.2, React Native 0.86.3, Expo SDK 57 (CNG, Android only)

**Primary Dependencies**: expo-router 57 (tabs + stack), TanStack Query 5, react-i18next 17,
AsyncStorage 2, expo-constants 57, `@solar-icons/react-native` 2.8.0 (via `Icon` only). **No new
dependencies.**

**Storage**: AsyncStorage key `nuqta.appearance` (device-local). No Supabase, SQLite or sync change.

**Testing**: Jest (`jest-expo` preset) + react-test-renderer; global AsyncStorage mock
(`tests/setup.ts`); Solar stubs via `moduleNameMapper`. Phone pass on the DEV build.

**Target Platform**: Android (phone `<serial>`, OnePlus, Android 15); Arabic RTL default, English ready.

**Project Type**: Mobile app (single Expo project, `src/` + `tests/`).

**Performance Goals**: Mode switch visible in ≤ 1 s on every screen (SC-003); following the phone in
≤ 2 s (SC-004); no extra start-up delay beyond one AsyncStorage read.

**Constraints**: Works fully offline; no flash of the other mode after the launch screen (FR-009);
touch targets ≥ 44 dp; no hard-coded user text; existing tokens/icons only.

**Scale/Scope**: 2 new routes, 1 new design-system component (and 1 removed), 1 feature module, 2
locale files, 4 tab screens trimmed, 4 test files.

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Constitution v1.3.0.*

| Principle | Status | How the plan meets it |
|---|---|---|
| I. Spec-Driven | ✅ | Spec + Clarifications done; this is the plan stage only. No tasks or code. |
| II. Simplicity / YAGNI | ✅ | Platform `Appearance` API instead of a theme system; reuse AsyncStorage, expo-constants, `FormGroup`, `SegmentedControl`, `AppHeader`. Net 0 new DS components (`SettingsRow` in, `SyncStatusBar` out). One new dependency, owner-approved in T016: `expo-splash-screen` (splash hold for FR-009). |
| III. Domain Correctness | ✅ n/a | No money, balance or transaction logic touched. |
| IV. Security | ✅ | No server access added; `profiles.theme` untouched; no secrets. |
| V. Shared Design System | ✅ | One row pattern (`SettingsRow`) shared by the sync row and all Settings rows; the strip look is removed instead of kept beside it. Icons only via `Icon`. |
| VI. Arabic/RTL | ✅ | All new strings in ar + en; chevrons from `i18n.dir()`; start alignment via `alignItems: 'flex-start'`; version and credit rendered LTR on purpose (FR-010, FR-014). |
| VII. Test Critical Behavior | ✅ | Appearance logic unit-tested (default, save, restore, follow-phone vs fixed, storage errors). Sync row states and taps tested. Screen behaviour tested without snapshots. |
| VIII. Boundaries | ✅ | Load/save in `src/features/settings/appearance.ts`; screens call hooks only; TanStack owns the preference lifecycle; Zustand not used for persisted data. |
| IX. Scope | ✅ | No backup/restore/export, language, privacy, support, delete-account row or nav-bar work. Sync engine, its scope and entities unchanged. |
| X. Agent Safety | ✅ | Plan only; no Git writes. `BottomNavigation.tsx` not edited (no unrelated refactor). |

**Post-design re-check (after Phase 1)**: still all ✅. The two judgment calls are recorded rather
than absorbed: deleting `SyncStatusBar` (V, justified in R6) and leaving the unused
`BottomNavigation.comingSoon` prop in place (X, R10).

## Project Structure

### Documentation (this feature)

```text
specs/010-settings-screen/
├── spec.md
├── plan.md                    # this file
├── research.md                # Phase 0
├── data-model.md              # Phase 1
├── quickstart.md              # Phase 1
├── contracts/
│   └── settings-ui.md         # Phase 1
├── checklists/requirements.md
└── tasks.md                   # Phase 2 (/speckit-tasks — not created here)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── _layout.tsx                         # EDIT: appearance gate around <Slot/> (R3)
│   └── (app)/
│       ├── about.tsx                       # NEW: About screen (pushed, no tab bar)
│       └── (tabs)/
│           ├── _layout.tsx                 # EDIT: settings route; drop coming-soon toast/list
│           ├── settings.tsx                # NEW: Settings screen
│           ├── index.tsx                   # EDIT: remove <SyncStatusIndicator/>
│           ├── persons.tsx                 # EDIT: remove <SyncStatusIndicator/>
│           ├── transactions.tsx            # EDIT: remove <SyncStatusIndicator/>
│           └── occasions.tsx               # EDIT: remove <SyncStatusIndicator/>
├── design-system/
│   ├── SettingsRow.tsx                     # NEW: shared settings row (R6)
│   ├── SyncStatusBar.tsx                   # DELETE: replaced by SettingsRow
│   └── Icon.tsx                            # EDIT: + palette, + cloudCheck (Solar Broken)
├── features/
│   ├── settings/
│   │   ├── appearance.ts                   # NEW: parse / toColorScheme / load / save
│   │   └── useAppearance.ts                # NEW: TanStack query + mutation
│   └── sync/
│       └── SyncStatusIndicator.tsx         # EDIT: synced entry, SettingsRow, own FormGroup
└── i18n/
    ├── index.ts                            # EDIT: register `settings` namespace
    └── locales/{ar,en}/
        ├── settings.json                   # NEW
        └── sync.json                       # EDIT: + status.synced

tests/
├── unit/settings/appearance.test.ts        # NEW
├── unit/settings/placement.test.ts         # NEW (source check: 4 tabs, tabs layout)
├── unit/sync/syncIndicator.test.ts         # EDIT: synced renders; states + taps
└── integration/settings/settings-screen.test.tsx  # NEW (Settings + About)
```

**Structure Decision**: Single Expo project as today. Routes in `src/app` (expo-router), the shared
row in `src/design-system`, appearance logic in a new `src/features/settings` module, sync behaviour
stays in `src/features/sync`. No `android/` edits (CNG); no `app.json` edits.

## Decisions taken in this plan (chosen / rejected)

| # | Topic | Chosen | Rejected, and why |
|---|---|---|---|
| D1 | Apply mode | `Appearance.setColorScheme` | JS preference inside `useColors` + manual status bar: more code, native surfaces left behind (R1) |
| D2 | Store choice | AsyncStorage `nuqta.appearance` | SQLite store (per account; wrong owner), secure-store / expo-application style deps (new dependency) (R2) |
| D3 | No flash | Root gate waits for the read | `useEffect` after first frame (flash); native plugin (overkill) (R3) |
| D4 | JS state owner | TanStack query + mutation | Zustand (persisted data not allowed there), context (extra provider) (R4) |
| D5 | Sync row | Keep `SyncStatusIndicator` logic, render `SettingsRow`, add `synced` | `variant` on `SyncStatusBar` (dead strip look), separate `SyncStatusRow` (duplicate pattern) (R5, R6) |
| D6 | Row component | New `SettingsRow`, delete `SyncStatusBar` | `FormSelector` (form-field look, would change other screens) (R6) |
| D7 | Version source | `expo-constants` `expoConfig.version` | `expo-application` (new dep), importing `app.json` (source file, not build) (R7) |
| D8 | versionCode | Unchanged (unset → 1) | Adding/raising it in 010 (spec: 010 changes no version) (R7) |
| D9 | Icons | `account`, `palette`*, `book`, `info`, `cloudCheck`* (*new Solar Broken) | Another icon package (FR-018) (R8) |
| D10 | Strings | New `settings` namespace; credit line identical in both files | Adding to `common.json`; code constant for the credit (R9) |
| D11 | Tab bar | Route + layout change only; `BottomNavigation` untouched | Removing its `comingSoon` prop now (nav-component edit, out of scope) (R10) |
| D12 | Credit layout | Container `direction: 'ltr'` (reads and wraps LTR, left-aligned in both languages) | Start-aligned in RTL: ragged-left multi-line English is harder to read (contract §4) |

## Implementation order (for /speckit-tasks; safety guards next to the change that needs them)

1. `appearance.ts` + `useAppearance.ts` + unit tests (logic first, fully testable).
2. Root gate in `src/app/_layout.tsx` (same phase as 1: the stored value must apply at start as soon
   as it can be written).
3. `Icon` entries, `SettingsRow`, `SyncStatusIndicator` switch to `SettingsRow` + synced, and
   **in the same step** removal from the four tabs and deletion of `SyncStatusBar`, with the test
   updates. The indicator must never be on zero screens or on tab screens in the new row look.
4. Locales, Settings route + tabs layout, About route, screen test.
5. Gates (tsc, eslint, Jest), then the phone pass ([quickstart.md](quickstart.md)).

## Needs the owner's decision

1. **English app name casing**: spec FR-011/FR-014 write "About nuqta" / "nuqta", but the 009
   app title in `home.json` is "Nuqta". Plan reuses `home:header.title` → "Nuqta" / "About Nuqta".
   Keep "Nuqta" (recommended, matches the approved app title), or force lowercase "nuqta" on About
   only?
2. **Android versionCode (parked)**: 010 leaves it unset (= 1) and shows the version name only. Keep
   parked for a later `chore/` or release feature (recommended), or decide a rule now in a
   separate change?
3. **English labels** for rows and sections (contract §6) are agent-written: "Preferences",
   "About the app", "Account and profile", "About Nuqta", "Version", "Automatic/Light/Dark". Approve
   or edit.
4. **Two new icons**: `palette` (Solar Broken `palette`) for Appearance and `cloud-check` for the
   synced row. The owner judges the drawings on the phone (quickstart 4.8).

## Complexity Tracking

No constitution violations to justify.
