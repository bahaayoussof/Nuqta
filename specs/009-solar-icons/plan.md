# Implementation Plan: Solar Icons (Broken)

**Branch**: `feature/009-change-icons` | **Date**: 2026-12-09 (amended the same day: one icon package) | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/009-solar-icons/spec.md`, with the owner's corrections
from 2026-12-09:
- #18 cloud-off, #24 login-2, #33 settings gear
- FR-004 one-style rule
- FR-008 Baby → user-heart (closest match)
- FR-012 Solar is the only icon package

## Summary

Move every icon from lucide-react-native to Solar Icons (Broken) behind one new design-system
component, `src/design-system/Icon.tsx`, then remove lucide-react-native.

- Screens pass an app-level `IconName`.
- `<Icon>` picks the Solar per-icon module, applies stroke 1.75 in one place, and renders Bold only when the bottom navigation asks for it.
- All 42 current icons move to Solar, as 41 distinct drawings.

Supporting changes:
- `@solar-icons/react-native` 2.8.0 replaces lucide-react-native as the only icon package.
- ESLint `no-restricted-imports` blocks barrel and root imports and keeps icon imports inside `Icon.tsx`.
- A Jest `moduleNameMapper` stubs the ESM-only package, and the nine lucide mocks are deleted.
- A new root README carries the CC BY 4.0 credit.

Nothing changes in layout, colour, copy, data or sync. The release bundle shrinks by the whole
lucide set.

## Decisions the owner asked to have settled

Each decision is final; the reasons and rejected alternatives are in [research.md](research.md).

| Question | Decision | Why (short) | Research |
|---|---|---|---|
| Entry point shape | `Icon.tsx` holds an `IconName` union (41 names), a registry `name → { broken, bold? }` of Solar per-icon modules only, and `<Icon name color size? variant?>`. Every `icon: LucideIcon` prop becomes `icon: IconName`. "newborn" uses `userHeart`. | One file owns the mapping (FR-002). An unknown name fails `tsc`. One package (FR-012). | R1 |
| Stroke 1.75 and Bold | `<Icon>` passes `strokeWidth={icon.strokeWidth}` (token 1.75) to the Solar component, so it is written once. The tab bar passes `variant={selected ? 'bold' : 'broken'}`, and the old "+0.75 stroke when selected" is removed. | Smallest path, and it reaches every render. A `SolarProvider` would need a new root provider and would miss the preview and tests. | R2 |
| Jest and ESM | A `moduleNameMapper` in `package.json` maps `@solar-icons/react-native/broken/*` and `/bold/*` to per-style Proxy stubs (`tests/mocks/solarBroken.js`, `solarBold.js`). The nine lucide `jest.mock` lines are deleted when lucide is uninstalled. | The Jest environment resolves only the `require` and `react-native` conditions; Solar exports only `import`, so `transformIgnorePatterns` cannot help. One mapper covers every test, and per-style stubs let a test tell Bold from Broken. Mocks of an uninstalled module would fail. | R3 |
| FR-003 barrel check | ESLint `no-restricted-imports` in `.eslintrc.json`: exact barrel and root paths are errors everywhere; any Solar subpath is an error outside `Icon.tsx` (override). Runs in `npm run lint` and in the existing **pre-commit** hook. | Standard and AST-based (catches multi-line imports and `require`). Runs before a commit lands. No new dependency. | R4 |
| Metro on SDK 57 / RN 0.86 | Expected to work with no config. Metro 0.84 has package exports on, adds the `import` condition for ES imports, and `mjs` is a source extension. A smoke `expo export` with source maps confirms it **before any call site changes**. **Fallback**: a minimal `metro.config.js` setting `resolver.unstable_conditionNames = ['import']`. If that also fails, stop and report; no `dist/` deep imports. | Static evidence from `metro-resolver` and `metro-config` in node_modules, confirmed by an export that fails loudly. | R5 |
| Icon-identity tests | Only `tests/unit/occasions/occasionTypes.test.ts` checks icons. Its expectation changes to `{cake, diamond, book, userHeart, gift, calendarMark}` and its lucide mock line goes. New: `tests/unit/design-system/icon.test.tsx` (registry, Bold only for the 5 tab names, stroke, colour, size) and `tests/integration/navigation/bottom-navigation.test.tsx` (active tab Bold, others and coming-soon Broken). | Tests behaviour, not pixels (Principle VII). | R6 |
| SC-005 measurement and check | `npx expo export --platform android --source-maps` before any change and after implementation. Pass: after `.hbc` **<** before; **0** lucide modules; ≤ 48 Solar modules (46 icons and 2 library files); no `dist/icons/style/`. Record the decrease. | Today's root-barrel imports put the whole lucide set (~1,600 modules) in the bundle; all of it leaves. The module counts prove what left and what came in. | R7 |

## Technical Context

**Language/Version**: TypeScript (strict, `moduleResolution: bundler`), React Native 0.86.3 / Expo SDK 57 (CNG), Hermes, Metro 0.84.5

**Primary Dependencies**:
- **Added**: `@solar-icons/react-native` 2.8.0 (pure JS, ESM-only `.mjs`; peers react ≥16.8, react-native ≥0.72, react-native-svg ≥13). It is the only icon package.
- **Removed**: lucide-react-native.
- **Existing**: react-native-svg 15.15.4.

**Storage**: N/A (no data change)

**Testing**: Jest via `jest-expo`, under `tests/unit` and `tests/integration`. No snapshot or visual tests. A phone pass covers appearance (quickstart Q7).

**Target Platform**: Android phone (owner's device), Arabic RTL default, English LTR, light and dark

**Project Type**: mobile app (single Expo project, `src/`)

**Performance Goals**: release bundle strictly smaller than before, with the lucide set gone (SC-005)

**Constraints**:
- per-icon imports only (FR-003)
- stroke 1.75 (FR-005)
- Broken everywhere except the active tab, with no exceptions (FR-004)
- one icon package (FR-012)
- no layout, colour or copy change (FR-015)
- decorative icons stay unlabelled (FR-017)

**Scale/Scope**:
- 1 new component and 2 test stubs
- 26 tracked source files plus the git-ignored preview change call sites
- 1 test updated, 2 tests added, and 9 lucide mock lines removed
- config: `package.json` (dependency swap and Jest mapper) and `.eslintrc.json`
- 1 new `README.md`

No NEEDS CLARIFICATION remain.

## Constitution Check

*GATE: checked before Phase 0 and re-checked after Phase 1 and after the 2026-12-09 amendment. All PASS. The recorded branch-name deviation is justified in the spec.*

| # | Principle | How this plan complies | Gate |
|---|---|---|---|
| I | Spec-Driven Development | Spec amended by the owner before the plan was updated; this plan; tasks next. No requirement added here. | PASS |
| II | Simplicity / YAGNI | One component, one registry, one icon package, no provider, no role layer, no mirroring logic. The dependency count does not grow (Solar replaces lucide). Config changes are a Jest mapper and one lint rule. | PASS |
| III | Domain Correctness | No money, balance or transaction logic touched. | PASS |
| IV | Security | No data or server change. The package is pure JS with no native code and no network use. | PASS |
| V | Shared Design System | Removes 27 scattered library imports in favour of one shared `Icon`. Existing components keep their roles and only change their icon prop type. Tokens are reused (`icon.size`, `icon.strokeWidth`, `useColors`). | PASS |
| VI | Arabic/RTL | RTL direction choice is unchanged at call sites. No new text, except the README credit line, which is not app UI. | PASS |
| VII | Test Critical Behavior | Behaviour tests for registry, stroke and Bold-on-active. No pixel tests. Appearance is checked on the phone. | PASS |
| VIII | Responsibility Boundaries | Presentation only. No logic moves into or out of the UI. | PASS |
| IX | Scope Discipline | Out of scope stays out: no layout or copy change, no nav-bar trial, no credits screen. | PASS |
| X | Agent Safety | No Git write made or planned. The branch was created by the hook and renamed on the owner's explicit request. | PASS (branch-name deviation recorded in the spec) |

## Project Structure

### Documentation (this feature)

```text
specs/009-solar-icons/
├── spec.md
├── plan.md              # this file
├── research.md          # Phase 0 (R1–R8)
├── data-model.md        # Phase 1: IconName registry, prop type changes
├── contracts/
│   └── icon-component.md  # <Icon> props, guarantees, import rules
├── quickstart.md        # Q0–Q7 validation
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source code (repository root)

```text
src/design-system/Icon.tsx              # NEW: IconName, registry, <Icon>
src/design-system/{AppHeader,BottomNavigation,BottomSheet,Button,CashFlowSummary,
  DatePickerSheet,FormScreen,FormSelector,NotesCard,OccasionRow,OptionList,
  SearchInput,SyncStatusBar,TextInput}.tsx   # icon props → IconName, render <Icon>
src/design-system/tokens.ts             # comment only: "Lucide" → "Solar" (values unchanged)
src/app/(app)/(tabs)/{index,occasions,persons,transactions}.tsx
src/app/(app)/{occasion,person,transaction}/[id]/index.tsx
src/features/occasions/{OccasionForm.tsx,occasionTypes.ts}
src/features/persons/PersonForm.tsx
src/features/sync/SyncStatusIndicator.tsx
src/features/transactions/TransactionForm.tsx
src/dev/DesignSystemPreview.tsx         # git-ignored; local edit only (FR-016)

tests/mocks/{solarBroken,solarBold}.js              # NEW: Proxy stubs (R3)
tests/unit/design-system/icon.test.tsx              # NEW (R6)
tests/integration/navigation/bottom-navigation.test.tsx  # NEW (R6)
tests/unit/occasions/occasionTypes.test.ts          # expectation → IconNames; lucide mock removed
tests/{integration,unit}/… (8 more files)           # lucide mock line removed (R3 list)

package.json         # + @solar-icons/react-native 2.8.0, − lucide-react-native; jest.moduleNameMapper
.eslintrc.json       # + no-restricted-imports (+ override for Icon.tsx)
README.md            # NEW: credit line (FR-014)
metro.config.js      # ONLY if the R5 fallback is needed
```

**Structure decision**: the existing single Expo project. The icon entry point lives with the other
shared components in `src/design-system/`. The test stubs go in a new `tests/mocks/` folder,
because no shared mock folder exists today.

## Implementation order (for /speckit-tasks)

The order puts each safety guard in the same step as the change that creates the risk (owner
preference: safety is structural, not procedural).

1. **Q0**: take the baseline bundle before touching anything.
2. Install `@solar-icons/react-native`, add the Jest mapper and stubs, and add the ESLint rule.
3. Create `Icon.tsx` with the full registry. Run the **Q1 smoke export** (fallback if needed). The lint rule from step 2 guards every later import from the start.
4. Change the design-system components to IconName props, together with their callers. Add `icon.test.tsx` and the bottom-navigation test. Update the occasion test.
5. Change the remaining screens and features, and the git-ignored preview, until no file imports lucide.
6. In one step: uninstall lucide-react-native and delete the nine lucide `jest.mock` lines. Run Q2, Q3, Q4 and Q6.
7. Add the README credit. Run Q5 (bundle after) and Q7 (phone pass), and report any clarity flags.

## Complexity Tracking

No unjustified violations. There is one recorded, owner-requested deviation, stated in the spec's
Constitution note: the branch name `feature/009-change-icons`. The dependency swap does not add a
package.
