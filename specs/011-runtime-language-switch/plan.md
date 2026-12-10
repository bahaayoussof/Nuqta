# Implementation Plan: Runtime Language Switch

**Branch**: `feature/011-runtime-language-switch` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/011-runtime-language-switch/spec.md` (incl. Clarifications 2026-12-10)

## Summary

Make the Settings Language row a working العربية / English control (System removed by the owner on
2026-12-10; see spec Clarifications) that switches the whole
running app, with no restart, and keeps every tab's state.

Most of the app already follows the live language: direction, chevrons, formats and sorting are
read through `useTranslation()` at render time ([research.md](research.md), "What already
follows"). The work is what is still fixed at startup, plus the choice itself:

- **Switch**: `i18n.changeLanguage` in place. No `I18nManager`, no remount (R1).
- **First launch** (was "System", superseded 2026-12-10): the phone's language from Hermes `Intl`,
  read once when nothing is stored (ar → Arabic, en → English, else Arabic) and saved; no new dependency,
  verified on the phone first, with `expo-localization` as the fallback if the check fails
  (owner pre-approved 2026-12-10) (R2).
- **Choice**: AsyncStorage `nuqta.language`, the Appearance pattern; applied by the existing root
  gate before the first screen (R3, R4).
- **Font and weights**: one `createStyles` helper in `tokens.ts` gives each file a per-language
  cached style sheet; `appLanguage` is deleted (R5).
- **No silent fallback**: `fallbackLng: false`, dev-only missing-key error (R6).
- **Completeness check**: one Jest test covering parity, used keys, runtime-built keys and Western
  digits; the one Arabic-Indic string is fixed (R7).

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.2, React Native 0.86.3, Expo SDK 57 (CNG, Android only)

**Primary Dependencies**: i18next 26 / react-i18next 17, TanStack Query 5, AsyncStorage 2,
expo-router 57, expo-splash-screen 57. **No new dependencies**, unless the R2 phone check fails:
then `expo-localization` (SDK 57) is added (owner pre-approved 2026-12-10) and recorded here.

**Storage**: AsyncStorage key `nuqta.language` (device-local). No Supabase, SQLite or sync change.

**Testing**: Jest (`jest-expo`) + react-test-renderer; global AsyncStorage mock (`tests/setup.ts`).
Phone pass on the DEV build ([quickstart.md](quickstart.md)).

**Target Platform**: Android (OnePlus, Android 15); Arabic RTL and English LTR.

**Project Type**: Mobile app (single Expo project, `src/` + `tests/`).

**Performance Goals**: switch visible in < 1 s (SC-001); no extra start-up delay beyond one
AsyncStorage read; style sheets built once per language per file.

**Constraints**: offline; no flash of the other language at launch (FR-018); state kept across a
switch (FR-024); Arabic output unchanged from today (FR-023); Western digits only (FR-013).

**Scale/Scope**: 2 new feature files, 1 new test file (+ language unit/screen tests), ~55 style
files converted mechanically, `tokens.ts`, `i18n/index.ts`, root layout, Settings screen, 2 locale
files.

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Constitution v1.3.0.*

| Principle | Status | How the plan meets it |
|---|---|---|
| I. Spec-Driven | ✅ | Spec + 3 clarifications done; plan stage only. No tasks or code. |
| II. Simplicity / YAGNI | ✅ | Reuses i18next's own switch, the Appearance storage/gate pattern and `SegmentedControl`. No new dependency (Hermes `Intl` first; fallback only with approval). One helper (`createStyles`) instead of a theming system. |
| III. Domain Correctness | ✅ n/a | No money, balance or transaction logic; `formatAmount`/`parseAmount` unchanged. |
| IV. Security | ✅ | No server access added; choice is device-local; no secrets. |
| V. Shared Design System | ✅ | Language row reuses `SettingsRow` + `SegmentedControl`. Every style sheet goes through the same `createStyles`; no per-screen font logic. |
| VI. Arabic/RTL | ✅ | This feature completes it: live direction, font and formats; language names stored as keys; completeness check enforces no missing text and Western digits. |
| VII. Test Critical Behavior | ✅ | Unit tests: parse/phone language/load/save (first launch ar/en/other, old 'system' value, unknown, storage errors, never re-resolved, save order). Completeness test. Screen test: switching keeps state and updates text. No snapshots. |
| VIII. Boundaries | ✅ | Load/save/resolve in `src/features/settings/language.ts`; screens call hooks only; TanStack owns the lifecycle; Zustand not used. |
| IX. Scope | ✅ | Arabic and English only; nothing on the account; no copy change except the digit fix. |
| X. Agent Safety | ✅ | Plan only; no Git writes. The style conversion is required by FR-016 (not an unrelated refactor) and changes no values. |

Post-design re-check (after Phase 1): unchanged, all ✅. The one risk is R2 (Hermes locale);
it is gated by a phone check in the first task and its fallback dependency is owner pre-approved
(2026-12-10), so no principle is bypassed.

## Project Structure

### Documentation (this feature)

```text
specs/011-runtime-language-switch/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R8
├── data-model.md        # AppLanguage (stored), applied language, text rules
├── quickstart.md        # automated checks + phone walk-through
├── contracts/
│   └── language-ui.md   # Language row, language.ts / useLanguage / createStyles interfaces
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
src/
├── i18n/
│   ├── index.ts                    # fallbackLng false, dev missing-key error, appLanguage removed
│   └── locales/{ar,en}/
│       ├── settings.json           # + language.ar / .en
│       └── transactions.json       # ar: validation.amountTooLarge digits → Western
├── features/settings/
│   ├── language.ts                 # NEW: parse / phone language / load / save
│   └── useLanguage.ts              # NEW: query, mutation (saves one at a time)
├── design-system/
│   ├── tokens.ts                   # createStyles + per-language font/typography
│   └── *.tsx                       # StyleSheet.create → createStyles; appLanguage → t.isArabic
└── app/
    ├── _layout.tsx                 # PreferencesGate waits for appearance + language
    ├── (app)/(tabs)/settings.tsx   # Language row control
    └── **/*.tsx                    # StyleSheet.create → createStyles (same values)

tests/unit/
├── i18n/completeness.test.ts       # NEW (R7)
└── settings/language.test.ts(x)    # NEW: logic + Settings switch keeps state
```

**Structure Decision**: single Expo project as today; the feature lives in
`src/features/settings/` beside Appearance, the shared helper in `src/design-system/tokens.ts`.

## Implementation order (for /speckit-tasks)

1. Phone check of R2 (Hermes locale), before anything else; if it fails, add `expo-localization`
   (pre-approved) and record it in plan + research.
2. `language.ts` + `useLanguage.ts` + tests; gate in `_layout.tsx`; `fallbackLng: false`.
3. `createStyles` in `tokens.ts`; convert files (design-system first, then screens), removing
   `appLanguage`. Typecheck after each batch.
4. Language row in Settings + keys; digit fix; completeness test.
5. Phone walk-through ([quickstart.md](quickstart.md)), both languages, light and dark.

## Complexity Tracking

No constitution violations to justify.
