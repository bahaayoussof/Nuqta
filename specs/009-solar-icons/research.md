# Research: Solar Icons (Broken)

**Feature**: 009-solar-icons | **Date**: 2026-12-09 (amended the same day: one icon package, Baby → user-heart) | **Spec**: [spec.md](spec.md)

All facts below were read from the repo's `node_modules` or from the published
`@solar-icons/react-native@2.8.0` tarball. The tarball was downloaded to a scratch folder and read
there; it was not installed. Each item gives the decision, the reason, and the alternatives
considered.

---

## R1 — Shape of the single icon entry point

**Decision**: one new file, `src/design-system/Icon.tsx`, holds:
- `IconName`: a string union of 41 app-level names.
- A registry: each name maps to a Broken component, plus a Bold component for the five tab names.
- The `<Icon>` component.

Every entry is a Solar per-icon module, so the app has one icon package (FR-012).

Props: `name`, `color` (required), optional `size` (default `icon.size`, 24), and an optional
`variant` (`'broken'` by default, `'bold'` only for the five tab names, enforced by the types).
Screens and shared components pass a name (`icon="add"`). They never pass a component. Every
`icon: LucideIcon` prop in the design system becomes `icon: IconName`.

**Names**: the names describe the drawing (`chevronLeft`, `bill`, `close`, `userHeart`), one per
current icon. Calendar and CalendarDays merge into `calendar` (spec #9/#10). So 42 current icons
become 41 names and 41 distinct Solar drawings; the full list is in [data-model.md](data-model.md).
The "newborn" occasion type uses `userHeart` (FR-008, closest match). The right-to-left choice stays
where it is today, at the call site (`rtl ? 'arrowRight' : 'arrowLeft'`). That keeps direction
behaviour unchanged and needs no mirroring logic.

**Why**:
- FR-001/FR-002 ask for one file that owns every name-to-drawing mapping.
- A string name lets `tsc` reject an unknown icon, which is the spec's edge case.
- A required `color` keeps today's explicit token colours at every call site, so no colour silently changes.

**Alternatives rejected**:
- Re-exporting Solar components from a design-system index. Screens would still hold component references, and swapping the set would touch every caller.
- An icon "role" layer (`role="tab"` picks the size). Today's sizes come from call-site offsets, so moving them would change layout code, which is out of scope.
- Purpose names such as `back`. The call sites already choose a direction, so a purpose name would force a change in RTL logic.

---

## R2 — Stroke 1.75 without repeating it, and Bold for the tab

**Decision**: `<Icon>` passes `strokeWidth={icon.strokeWidth}` (the token, 1.75) to the Solar
component it renders. This is one place for all 41 names. The bottom navigation renders
`<Icon name={tabIcon} variant={tab.selected ? 'bold' : 'broken'} color={color} />`. Today's
"thicker stroke when selected" trick (`icon.strokeWidth + 0.75`) is removed. Bold icons are filled
(`fill="currentColor"`), so the stroke width has no effect on them.

**Why**: the package's `IconBase` reads `strokeWidth` from props, falling back to a `SolarProvider`
context and then to 1.5. A prop set inside the one component that renders every icon is the
smallest guaranteed path.

**Alternatives rejected**:
- `SolarProvider strokeWidth={1.75}` at the app root. It adds a new provider to `_layout.tsx`, and it does not reach the git-ignored preview or tests that render components without the root layout.
- Repeating the stroke at every call site. That is the duplication the owner asked to avoid.

---

## R3 — Jest and the ESM-only package

**Facts**:
- The test environment (`@react-native/jest-preset/jest/react-native-env.js`) resolves package exports with the conditions `['require', 'react-native']`.
- Solar's `exports` only offers `import` (plus `types`). Jest therefore **cannot resolve** `@solar-icons/react-native/broken/home` at all.
- jest-expo's transform also only matches `\.[jt]sx?$`, which excludes `.mjs`.

**Decision**: add a `moduleNameMapper` to the `jest` block in `package.json`:
- `^@solar-icons/react-native/broken/.+$` → `tests/mocks/solarBroken.js`
- `^@solar-icons/react-native/bold/.+$` → `tests/mocks/solarBold.js`

Each stub is the same Proxy idea as today's lucide mocks: any export name returns a string, so the
icon renders as a plain named element. The two stubs prefix the style (`broken/HomeIcon` vs
`bold/HomeIcon`), so a test can tell Bold from Broken. Jest merges project `moduleNameMapper`
entries with the preset's, so the preset's own mappings stay.

**lucide removal (FR-012/FR-013)**: the nine `jest.mock('lucide-react-native', …)` lines are
deleted in the same step that uninstalls the package. They must be: `jest.mock` of a module that
no longer resolves fails the test file. The test files are:
- `tests/integration/auth/sign-up-callback-screens.test.tsx`
- `tests/integration/persons/person-details-review-fixes.test.tsx`
- `tests/integration/sync/sync-issues-errors.test.tsx`
- `tests/integration/transactions/{balances.test.ts,edit-screen.test.tsx,list-screen.test.tsx,record-screen.test.tsx}`
- `tests/unit/occasions/occasionTypes.test.ts`
- `tests/unit/sync/syncIndicator.test.ts`

**Why**:
- The mapper works for **every** test, including ones that never mocked icons but will now reach `Icon.tsx` through `Button` or `TextInput`.
- It lives in one place.
- `transformIgnorePatterns` cannot fix a module that does not resolve, and it would still need `.mjs` transform and export-condition changes.

**Alternatives rejected**:
- Per-file `jest.mock(…, { virtual: true })` in each test. That means one mock per Solar subpath, over 40 lines, in every rendering test, and it breaks the moment a component gains an icon.
- `transformIgnorePatterns` plus `customExportConditions: ['import', …]` plus an `.mjs` transform. That is three config changes that run real SVG code in Jest for no test value, and it would also change how other packages resolve.

---

## R4 — The barrel-import check (FR-003) and the single entry point (FR-001)

**Decision**: ESLint `no-restricted-imports` in `.eslintrc.json`.
- **Everywhere**:
  - `paths` forbid the exact barrel and root names: `@solar-icons/react-native` and `@solar-icons/react-native/{broken,bold,linear,outline,line-duotone,bold-duotone}`. Each comes with a message that cites FR-003 and the 4.6 MB cost.
  - `patterns` forbid `@solar-icons/*` outside the icon entry point (FR-001).
- **An override for `src/design-system/Icon.tsx` only** drops the `patterns` and keeps the `paths`. So the one file allowed to import icons can still only import single icons.

lucide needs no rule: once it is uninstalled, any import of it fails type checking and bundling.

**Where it runs**: `npm run lint` and the existing **pre-commit hook** (`.githooks/pre-commit` runs
`eslint .`), so a barrel import cannot be committed. The pre-push hook runs the full Jest suite.

**Why**:
- It is the standard rule, needs no new dependency, and runs before code lands.
- The per-file override states FR-001 exactly.
- A Jest test that scans the source with regexes would be weaker: multi-line imports, `require`, dynamic `import()` and re-exports are easy to miss.

**Alternative rejected**: a Jest source-scan test. It is more custom code, it is weaker than the AST-based rule, and it runs later (pre-push, not pre-commit).

**Proof the rule works**: quickstart Q3 adds a throw-away file with a barrel import, shows that
`eslint` fails on it, and deletes the file.

---

## R5 — Do Expo SDK 57 / React Native 0.86 resolve the per-icon subpaths?

**Facts (static)**:
- The repo has no `metro.config.js`, so Expo's default configuration applies.
- `metro-config` 0.84.5 defaults have `unstable_enablePackageExports: true`.
- `metro-resolver`'s `matchSubpathFromExportsLike.js` asserts `"default"` plus `"import"` when `context.isESMImport === true` (an ES `import` declaration), and `"require"` otherwise.
- Expo's source extensions include `mjs` (`@expo/config` `getBareExtensions`, `isModern: true`).
- TypeScript's `moduleResolution` is `bundler` (from `expo/tsconfig.base`), which reads the `types` export (`dist/icons/broken/*.d.mts`, present in the tarball).

**Decision**: expect them to resolve with **no Metro config change**. Confirm it with a smoke export
before any call site changes (task 1, quickstart Q1):
1. Import one Broken and one Bold icon in `Icon.tsx`.
2. Run `npx expo export --platform android --source-maps`.
3. The export must succeed, and its source map must list `@solar-icons/react-native/dist/icons/broken/<name>.mjs` and `.../bold/<name>.mjs`, with **no** `dist/icons/style/` or `dist/index.mjs` entry.

**Fallback** if the export says "Unable to resolve": add a minimal `metro.config.js` that extends
`expo/metro-config`'s `getDefaultConfig` and sets `resolver.unstable_conditionNames = ['import']`.
That makes the `import` condition unconditional, whatever `isESMImport` reports. Then re-run the
same smoke export.

If that fails too, stop and report to the owner. Do not import `dist/...` deep paths: they bypass
the package's exports, and Metro warns about them.

---

## R6 — Tests that assert icon identity

**Facts**: one test asserts icon identity: `tests/unit/occasions/occasionTypes.test.ts`, case
"uses the approved icons (R3)". It expects the lucide names
`{ wedding: 'Cake', engagement: 'Gem', marriage_contract: 'BookOpen', newborn: 'Baby', birthday: 'Gift', other: 'CalendarHeart' }`.
No other test checks which icon is used. `tests/unit/sync/syncIndicator.test.ts` mocks lucide but
never reads icons.

**Decision**:
- `occasionTypeIcon` becomes `Record<OccasionType, IconName>`.
- The test expects `{ wedding: 'cake', engagement: 'diamond', marriage_contract: 'book', newborn: 'userHeart', birthday: 'gift', other: 'calendarMark' }`.
- Its lucide mock line is deleted (R3). Its other two cases (every type has an icon and labels; the list matches the database constraint) do not change.

**New tests** (behaviour, not pixels, per Principle VII):
- `tests/unit/design-system/icon.test.tsx`:
  - Every `IconName` has a Broken drawing.
  - Exactly the five tab names have Bold.
  - `<Icon>` hands the drawing `strokeWidth` 1.75, the given `color`, and the default size of 24.
- `tests/integration/navigation/bottom-navigation.test.tsx`:
  - The selected tab renders the Bold stub and the others render Broken.
  - A "coming soon" tab stays Broken.
  - Labels and the `selected` state are unchanged.

---

## R7 — SC-005: bundle size before and after, and the check

**Fact that matters**: today 27 files import `lucide-react-native` from its **root barrel**, and
Metro does not tree-shake. So the current bundle contains the whole lucide set, about 1,600 icon
modules. After this feature, lucide is gone entirely. The bundle gains only the 46 Solar icon files
in use (41 Broken and 5 Bold) plus 2 Solar library files (`IconBase`, `SolarProvider`). **The bundle
must shrink by roughly the whole lucide set.**

**Method**:
1. Before any source change, run `npx expo export --platform android --source-maps --output-dir <scratchpad>/bundle-before`.
2. After implementation, run the same command into `bundle-after`.
3. For each, record the size in bytes of the Hermes bundle (`_expo/static/js/android/*.hbc`).
4. From the source map, record the number of modules under `lucide-react-native/` and under `@solar-icons/react-native/`.
5. Keep the numbers as task evidence (in tasks.md, not in the repo).

**Pass when all of these hold**:
- after `.hbc` bytes **<** before `.hbc` bytes (a strict decrease);
- **0** `lucide-react-native/` modules after (the whole set is gone);
- **≤ 48** `@solar-icons/react-native/` modules after (46 icon files and 2 library files);
- no `dist/icons/style/` or `dist/index.mjs` module.

The decrease itself is recorded, both the byte difference and the lucide module count that
disappeared. If the bundle does not shrink, or any check above fails, SC-005 fails; a barrel import
is the first thing to look for.

**Why these checks**: the module counts prove what left the bundle and what came in, which a single
size number cannot. The strict decrease is the owner's stronger expectation, and a fixed byte target
would be arbitrary before Q0 has measured the baseline.

---

## R8 — README and attribution

**Facts**: there is no root `README.md`, only the generated `.expo/README.md`. There is no Settings
screen; the tab is `comingSoon`.

**Decision**: create `README.md` containing the app name, one line on what it is, and a
**Credits** section with the exact line
"Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified." (FR-014). The Settings credits
screen is not built here.
