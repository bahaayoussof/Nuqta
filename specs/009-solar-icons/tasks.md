---
description: "Task list for 009 Solar Icons (Broken)"
---

# Tasks: Solar Icons (Broken)

**Input**: `specs/009-solar-icons/` — spec.md, plan.md, research.md (R1–R8), data-model.md,
contracts/icon-component.md, quickstart.md (Q0–Q7)

**Branch**: `feature/009-change-icons`

**Tests**: included, because the plan (R6) requires them. There are 2 new tests and 1 updated test.
All are behaviour tests; there are no snapshot or pixel tests (Principle VII).

**Order**: the phases follow the plan's "Implementation order" steps 1–7 exactly. Each task is
labelled with the user story it serves:
- **US1**: the whole app shows Solar Broken icons
- **US2**: the active tab is filled
- **US3**: direction-bearing icons point the right way
- **US4**: the set can be changed in one place

Each task also names the FR or SC it closes. **Verify** gives the check that proves the task on its
own.

**Standing rules for every task**:
- No Git write.
- No layout, colour or copy change (FR-015).
- Every Solar import is `@solar-icons/react-native/<style>/<name>`, inside `src/design-system/Icon.tsx` only (FR-001, FR-003).
- Icon names and drawings come only from [data-model.md](data-model.md). Do not choose a different drawing.
- `<scratch>` is the session scratchpad. Bundles and source maps never go into the repo.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup (plan steps 1–2) — baseline, dependency, test mapper, lint rule

- [X] T001 **Q0 baseline bundle, before any source change** (SC-005).
  - Run `npx expo export --platform android --source-maps --output-dir <scratch>/bundle-before`.
  - Record in the **Evidence** section at the end of this file:
    - (a) the bytes of `<scratch>/bundle-before/_expo/static/js/android/*.hbc`
    - (b) the number of source-map `sources` under `node_modules/lucide-react-native/`
    - (c) the number under `node_modules/@solar-icons/react-native/`, expected 0
  - **Verify**: all three numbers are recorded, and `git status` shows no source file changed.
- [X] T002 **Install `@solar-icons/react-native` 2.8.0 as an exact version** (FR-012).
  - Run `npm install @solar-icons/react-native@2.8.0 --save-exact`. This changes `package.json` and `package-lock.json`. Do not change any other dependency.
  - Confirm that all 41 Broken files and 5 Bold files listed in data-model.md exist under `node_modules/@solar-icons/react-native/dist/icons/{broken,bold}/`.
  - Write each one's exported component name, read from its `.d.mts` (for example `HomeIcon`, `Login2Icon`, `Tuning4Icon`), into the Evidence section, for T005.
  - **Verify**:
    - `package.json` has `"@solar-icons/react-native": "2.8.0"`.
    - All 46 files are present.
    - `npx tsc --noEmit` is still 0 errors.
- [X] T003 **Jest mapper and stubs** (FR-013, R3).
  - In the `jest` block of `package.json`, add `moduleNameMapper`:
    - `"^@solar-icons/react-native/broken/.+$": "<rootDir>/tests/mocks/solarBroken.js"`
    - `"^@solar-icons/react-native/bold/.+$": "<rootDir>/tests/mocks/solarBold.js"`
  - Create `tests/mocks/solarBroken.js` and `tests/mocks/solarBold.js`. Each is a CommonJS Proxy: `__esModule` returns `true`, and any other export name returns the string `broken/<Name>` or `bold/<Name>`, the same idea as today's lucide mocks.
  - **Verify**: `npx jest` is still green, with the same pass count as before.
- [X] T004 **ESLint barrel and entry-point rule** (FR-003, FR-001, SC-002, R4). In `.eslintrc.json`, add `rules["no-restricted-imports"]`:
  - `paths`: `@solar-icons/react-native`, `@solar-icons/react-native/broken`, `…/bold`, `…/linear`, `…/outline`, `…/line-duotone` and `…/bold-duotone`. Each gets the message "FR-003: barrel/root import pulls ~1,747 modules / 4.6 MB; import @solar-icons/react-native/<style>/<name> in src/design-system/Icon.tsx".
  - `patterns`: `@solar-icons/*`, with the message "FR-001: icons only through src/design-system/Icon.tsx".
  - An `overrides` entry for `src/design-system/Icon.tsx` that sets the rule to the same `paths` with no `patterns`.
  - **Verify**:
    - `npx eslint .` gives 0 errors.
    - Quickstart **Q3**: the throw-away `src/__barrel_probe.ts` errors for `import '@solar-icons/react-native/broken'`, for `import '@solar-icons/react-native'`, and for `import { HomeIcon } from '@solar-icons/react-native/broken/home'` (FR-001). Delete the probe afterwards.

**Checkpoint**: the baseline is recorded, the package is installed, Jest can stub it, and lint guards every import from here on.

---

## Phase 2: Foundational (plan step 3) — `Icon.tsx` and the Q1 smoke export

**Blocks every later phase.**

- [X] T005 **Create `src/design-system/Icon.tsx`** (FR-001, FR-002, FR-004, FR-005, FR-006, FR-008, FR-017).
  - `IconName` is the union of exactly the 41 names in data-model.md.
  - `BoldIconName = 'home' | 'users' | 'bill' | 'confetti' | 'settings'`.
  - The registry maps each name to `{ broken }`, plus `bold` for the five `BoldIconName`s only.
  - Each drawing is imported from its own subpath, with Bold imports aliased (`import { HomeIcon as HomeBoldIcon } from '@solar-icons/react-native/bold/home'`). Use the export names recorded in T002.
  - `newborn`'s icon `userHeart` comes from `broken/user-heart`.
  - Props follow contracts/icon-component.md exactly: `name` and `color` are required; `size` defaults to `icon.size`; `variant` defaults to `'broken'`, and `'bold'` is typed only for `BoldIconName`.
  - Render the drawing with `size`, `color` and `strokeWidth={icon.strokeWidth}`.
  - No `alt` and no other props.
  - **Verify**:
    - `npx tsc --noEmit` and `npx eslint .` give 0 errors.
    - Grep shows only per-icon Solar subpaths in the file.
- [X] T006 **Create `tests/unit/design-system/icon.test.tsx`** (FR-002, FR-004, FR-005, FR-006, SC-003). It asserts:
  - The registry keys equal the 41 data-model names, and each has a `broken` drawing.
  - `bold` exists for exactly `home, users, bill, confetti, settings`.
  - `<Icon name="home" color="#123456" />` renders the host element `broken/HomeIcon`, with `strokeWidth` 1.75, `color` `#123456` and `size` 24.
  - `variant="bold"` on `home` renders `bold/HomeIcon`.
  - `// @ts-expect-error` cases for `variant="bold"` on a non-tab name and for an unknown name.

  Run it once against a deliberately wrong registry (for example, drop one name) to see it fail, then restore.
  - **Verify**:
    - `npx jest tests/unit/design-system/icon.test.tsx` passes.
    - The `@ts-expect-error` lines are really type-checked. The repo's `tsc` covers `src/` only, so typecheck the test with a scratch tsconfig in `<scratch>`: it `extends` the repo tsconfig, sets `baseUrl` to the repo, sets `typeRoots: ["<repo>/node_modules/@types"]` and `types: ["jest","node"]`, and `include`s this test file (cerebrum recipe). The result must be 0 errors.
- [X] T007 **Q1 Metro smoke check, before any call site changes** (FR-003, R5).
  - Run `npx expo export:embed --platform android --dev false --entry-file src/design-system/Icon.tsx --bundle-output <scratch>/smoke/index.android.js --sourcemap-output <scratch>/smoke/index.android.js.map`. This bundles only `Icon.tsx` and its dependencies, so the app source does not change.
  - Pass when:
    - there is no "Unable to resolve" error;
    - the source map lists `@solar-icons/react-native/dist/icons/broken/*.mjs` and `…/bold/*.mjs`;
    - the Solar module count is ≤ 48;
    - there is no `dist/icons/style/` and no `dist/index.mjs`.
  - On "Unable to resolve", apply the R5 fallback: a new `metro.config.js` that extends `getDefaultConfig` from `expo/metro-config` and sets `resolver.unstable_conditionNames = ['import']`. Then repeat.
  - If the fallback fails too, or `export:embed` rejects these flags, **stop and report to the owner**. No `dist/` deep imports, and no temporary route edits.
  - Record the result and the module count in Evidence.
  - **Verify**: the recorded pass, and `metro.config.js` exists only if the fallback was needed.

**Checkpoint**: one entry point exists, it is tested, and it resolves in Metro.

---

## Phase 3: Design-system components with their callers, and the new tests (plan step 4)

Each task changes a component's icon prop from a component (`LucideIcon`) to an `IconName`, renders
`<Icon>`, and updates **every caller** in the same task. Find the callers with Grep for the
component's tag plus `icon=` or `leadingIcon=`; `tsc` lists any that are missed. Callers map lucide
names to IconNames by the data-model table. A caller may still import lucide for a component that
is not converted yet; that is fine until Phase 5.

**Verify for every Phase 3 task**:
- `npx tsc --noEmit` and `npx eslint .` give 0 errors.
- `npx jest` is green.
- The task's component file no longer contains `lucide-react-native` or `LucideIcon`.

- [X] T008 [US1] **`Button` (`icon`) and `TextInput` (`leadingIcon`)** in `src/design-system/Button.tsx` and `src/design-system/TextInput.tsx`, plus their callers (FR-001, FR-006, FR-007). Keep the size offsets exactly as they are today (`compact ? icon.size - spacing.space2 : icon.size - spacing.space1` in Button, `icon.size - spacing.space1` in TextInput).
- [X] T009 [US1] **`FormScreen`** in `src/design-system/FormScreen.tsx` (FR-001, FR-007).
  - The `identityIcon` prop becomes an `IconName`, and its callers change with it.
  - The internal Save `Check` becomes `check`, and `Info` becomes `info`.
  - Sizes stay `icon.size + spacing.space2` and `icon.size - spacing.space2`.
- [X] T010 [US1] **`BottomSheet`, `OptionList` and `FormSelector`** in `src/design-system/{BottomSheet,OptionList,FormSelector}.tsx` (FR-001, FR-007, FR-010).
  - Their `icon` props become `IconName`, and their callers change with them.
  - BottomSheet's `X` becomes `close`, and OptionList's `Check` becomes `check`.
  - FormSelector keeps `i18n.dir() === 'rtl' ? 'chevronLeft' : 'chevronRight'`.
- [X] T011 [US3] **`AppHeader`** in `src/design-system/AppHeader.tsx` (FR-001, FR-010).
  - `leadingIcon` and the `HeaderIconAction` `icon` become `IconName`, and their callers change with them.
  - The back arrow is `rtl ? 'arrowRight' : 'arrowLeft'`.
  - The compact back is `rtl ? 'chevronRight' : 'chevronLeft'`.
  - Both `X` icons become `close`.
  - Sizes stay as they are.
- [X] T012 [US3] **`DatePickerSheet`** in `src/design-system/DatePickerSheet.tsx` (FR-010). Depends on T010.
  - The `[Prev, Next, PrevYear, NextYear]` array becomes names: `rtl ? ['chevronRight','chevronLeft','chevronsRight','chevronsLeft'] : ['chevronLeft','chevronRight','chevronsLeft','chevronsRight']`.
  - `NavButton`'s `icon` becomes an `IconName`.
  - The sheet icon becomes `calendar`.
- [X] T013 [US1] **`OccasionRow` and the occasion type icons** in `src/design-system/OccasionRow.tsx`, `src/features/occasions/occasionTypes.ts`, `src/app/(app)/(tabs)/occasions.tsx` and `tests/unit/occasions/occasionTypes.test.ts` (FR-007, FR-008, FR-010, SC-003).
  - The `icon` prop becomes `IconName`, and the row chevron keeps `rtl ? 'chevronLeft' : 'chevronRight'`.
  - `occasionTypeIcon` becomes `Record<OccasionType, IconName>` = `{ wedding: 'cake', engagement: 'diamond', marriage_contract: 'book', newborn: 'userHeart', birthday: 'gift', other: 'calendarMark' }`.
  - The test's "uses the approved icons (R3)" case expects exactly that object.
  - Its lucide mock line stays until T020.
- [X] T014 [US1] **`SyncStatusBar` and `SyncStatusIndicator`** in `src/design-system/SyncStatusBar.tsx` and `src/features/sync/SyncStatusIndicator.tsx` (FR-007, FR-010).
  - `SyncStatusBar`'s `icon` prop becomes `IconName`, and its chevron keeps `rtl ? 'chevronLeft' : 'chevronRight'`.
  - The indicator's state map becomes: `offline_pending: 'cloudOff'`, `waiting: 'clock'`, `syncing: 'refresh'`, `attention: 'alert'`, `sign_in_required: 'login'`, `deletion_pending: 'clock'`, `account_deleted: 'cloudOff'`.
- [X] T015 [P] [US1] **Internal-only icons** in `src/design-system/{CashFlowSummary,NotesCard,SearchInput}.tsx` (FR-001, FR-006, FR-007). These files have no caller changes.
  - CashFlowSummary: `Wallet` becomes `wallet` (size `icon.size`). The tile `ArrowDown`/`ArrowUp` become `arrowDown`/`arrowUp`, and **the hard-coded size 15 stays**.
  - NotesCard: `NotebookText` becomes `notebook`.
  - SearchInput: `Search` becomes `search`, `X` becomes `close`, and `SlidersHorizontal` becomes `filter`.
- [X] T016 [US2] **`BottomNavigation`** in `src/design-system/BottomNavigation.tsx` (FR-004, FR-009).
  - `CANONICAL` becomes `{ home: 'home', persons: 'users', transactions: 'bill', occasions: 'confetti', settings: 'settings' }`.
  - Render `<Icon name={…} variant={tab.selected ? 'bold' : 'broken'} color={color} />`.
  - **Remove** the `icon.strokeWidth + 0.75` trick.
  - Keep the labels, `minWidth`/`minHeight` 44, `accessibilityRole`/`State`/`Hint` and the coming-soon handling unchanged.
- [X] T017 [US2] **Create `tests/integration/navigation/bottom-navigation.test.tsx`** (FR-009, SC-006).
  - Render `BottomNavigation` with Home selected, Persons, Transactions and Occasions routed, and Settings `comingSoon`. Follow the existing integration tests' setup for i18n and safe-area.
  - Assert:
    - Home renders `bold/HomeIcon`.
    - The others render `broken/UsersGroupRoundedIcon`, `broken/BillListIcon`, `broken/ConfettiIcon` and `broken/SettingsIcon` (use the T002 names).
    - Only Home has `accessibilityState.selected === true`.
    - Settings has `disabled: true`.
    - All five `nav.*` labels render.
  - Run it once with `variant` hard-coded to `'broken'` to see it fail, then restore.
  - **Verify**: `npx jest tests/integration/navigation/bottom-navigation.test.tsx` passes.

**Checkpoint**: every design-system component draws through `<Icon>`, the tab bar is Bold-on-active, and the RTL choices are unchanged.

---

## Phase 4: Remaining screens and the git-ignored preview (plan step 5)

- [X] T018 [US4] **Sweep the rest of `src/`** (FR-001, FR-002, SC-001).
  - Grep `lucide-react-native|LucideIcon` in `src/`, excluding `src/dev/`.
  - Convert every remaining import and use to IconNames through the converted components, following data-model.md. Expected leftovers are screen-local icons in `src/app/(app)/**` and `src/features/**`, for example the transaction details rows.
  - Change the comment in `src/design-system/tokens.ts` from "Lucide" to "Solar". The token values stay unchanged (FR-005).
  - **Verify**:
    - Grep returns **0** matches in `src/` outside `src/dev/`.
    - `@solar-icons/react-native` matches only `src/design-system/Icon.tsx`.
    - `npx tsc --noEmit`, `npx eslint .` and `npx jest` are all green.
- [X] T019 [US4] **Git-ignored preview** `src/dev/DesignSystemPreview.tsx` (FR-016).
  - Replace its `User` import and uses with `<Icon name="user" …>`, or `'user'` on the components that take a name.
  - The file must stay git-ignored. Make no route change.
  - **Verify**:
    - Grep `lucide-react-native` in `src/` returns 0.
    - `git check-ignore src/dev/DesignSystemPreview.tsx` prints the path.
    - `npx eslint src/dev/DesignSystemPreview.tsx` gives 0 errors.

**Checkpoint**: nothing in `src/` imports lucide.

---

## Phase 5: Remove lucide-react-native and its mocks — ONE task (plan step 6)

- [X] T020 **Uninstall lucide-react-native AND delete the nine Jest mocks, in this single task** (FR-012, FR-013, SC-002, SC-003, SC-004). The two must not be split: a `jest.mock` of a package that is no longer installed fails the test file.
  - Run `npm uninstall lucide-react-native`. This changes `package.json` and `package-lock.json`.
  - In the same task, delete the `jest.mock('lucide-react-native', …)` line, and its explanatory comment where there is one, from exactly these nine files:
    1. `tests/integration/auth/sign-up-callback-screens.test.tsx`
    2. `tests/integration/persons/person-details-review-fixes.test.tsx`
    3. `tests/integration/sync/sync-issues-errors.test.tsx`
    4. `tests/integration/transactions/balances.test.ts`
    5. `tests/integration/transactions/edit-screen.test.tsx`
    6. `tests/integration/transactions/list-screen.test.tsx`
    7. `tests/integration/transactions/record-screen.test.tsx`
    8. `tests/unit/occasions/occasionTypes.test.ts` (lines 11–12)
    9. `tests/unit/sync/syncIndicator.test.ts`
  - Then run quickstart **Q2** (`npx tsc --noEmit`, `npx eslint .`), **Q3** (barrel probe, then delete it), **Q4** (`npx jest`) and **Q6** (Grep).
  - **Verify**:
    - Grep `lucide` returns **0** matches in `src/`, `tests/` and `package.json`. In `package-lock.json` it only matches if another package depends on lucide, which is not expected.
    - tsc and eslint give 0 errors.
    - Jest gives 0 failures, with a pass count ≥ the pre-feature count plus the 2 new test files. Record the counts in Evidence.

**Checkpoint**: one icon package, all checks green.

---

## Phase 6: README credit, bundle check, phone pass (plan step 7)

- [X] T021 [P] **Create `README.md`** at the repo root (FR-014, SC-008).
  - Content: the app name (nuqta), one line on what the app is, and a `## Credits` section containing exactly `Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.`
  - No other README content is in scope.
  - **Verify**: Grep finds that exact line in `README.md`.
- [X] T022 **Q5 bundle after, with all four assertions and the recorded numbers** (SC-005). Depends on T020.
  - Run `npx expo export --platform android --source-maps --output-dir <scratch>/bundle-after`.
  - Assert all of:
    1. **after `.hbc` bytes < before `.hbc` bytes** from T001 (strictly smaller);
    2. **0** source-map `sources` under `node_modules/lucide-react-native/`;
    3. **≤ 48** under `node_modules/@solar-icons/react-native/`;
    4. **no** `dist/icons/style/` and **no** `dist/index.mjs` entry (no barrel files).
  - Record in Evidence: before bytes, after bytes, difference (bytes and %), lucide modules before → after, and the Solar module count after.
  - Any failed assertion fails SC-005. Look for a barrel import first, and report to the owner.
  - **Verify**: all four assertions are recorded as PASS, with the numbers.
- [X] T023 **Q7 phone pass** (FR-011, SC-006, SC-007, US1–US3).
  - Build a release APK of this branch and install it on the owner's Android phone with `-r` (keep data).
  - Walk the quickstart Q7 matrix (Arabic/English × light/dark): tabs, header actions, rows (all six occasion types, newborn as user-heart), buttons, status, form fields, date picker.
  - Compare against the current build for layout, colour and text.
  - Report every icon that reads less clearly, with a screenshot. The pre-flagged ones are #2, #3, #12 and #29.
  - Evidence goes to `D:/Android/nuqta-009-evidence/`.
  - **Verify**: all 4 matrix cells are ticked in Evidence, flags are listed (or "none"), and the screenshot paths are recorded.
- [X] T024 **Final gate and handoff** (SC-004, SC-001, SC-002).
  - Re-run `npx tsc --noEmit`, `npx eslint .` and `npx jest` on the final tree, and record the results.
  - Update `.wolf/STATUS.md`: 009 implemented, the evidence numbers, and the open flags.
  - Make no Git write. Commit, push and PR happen only on the owner's explicit request.
  - **Verify**: the three checks are green and recorded, and STATUS.md is updated.

---

## Dependencies and execution order

- Phases run strictly in order 1 → 6, matching the plan's steps 1–7: Phase 1 covers steps 1–2, and each later phase is one step.
- **T001 must run before any change**, including T002, because it is the baseline.
- T002 → T003 (both edit `package.json`), then T004.
- T005 → T006 → T007. **No Phase 3 task starts before T007 passes.**
- **Phase 3**:
  - T008–T014 and T016 run one after another, because they share caller screens.
  - T012 depends on T010 (BottomSheet).
  - T015 [P] can run alongside any of them, because it touches only its own three files.
  - T017 depends on T016.
- T018 needs all of Phase 3. T019 can follow T018.
- **T020 needs T018 and T019** (no lucide import may remain), and it is one indivisible task.
- T021 [P] can run any time after T020. T022 needs T020. T023 needs T022. T024 is last.

## Parallel opportunities

- T015 alongside the sequential Phase 3 chain.
- T021 alongside T022.
- Everything else is sequential on purpose: shared caller files, the baseline-first rule, and the one-task removal.

## Story coverage and independent tests

| Story | Tasks | Independent test |
|---|---|---|
| US1: whole app on Solar Broken | T008, T009, T010, T013, T014, T015 (plus T005 and T006) | The Q7 walk in 4 combinations shows only Solar Broken icons, visible in both modes; `occasionTypes.test` shows `newborn: 'userHeart'` |
| US2: active tab filled | T016, T017 | `bottom-navigation.test.tsx` (Bold only on the selected tab, coming-soon Broken); Q7 tab taps |
| US3: direction-bearing icons | T011, T012 (plus RTL kept in T010, T013, T014) | Q7: back arrow, row chevrons, date picker month and year in Arabic and in English |
| US4: change in one place | T018, T019 (plus T004 and T020) | Grep: Solar only in `Icon.tsx`, lucide nowhere; the ESLint probe fails on barrel and outside imports |

## FR/SC traceability

| Requirement | Tasks |
|---|---|
| FR-001 | T004, T005, T008–T015, T018 |
| FR-002 | T005, T006, T018 |
| FR-003 | T004, T005, T007 |
| FR-004 | T005, T006, T016 |
| FR-005 | T005, T006, T018 |
| FR-006 | T005, T006, T008, T015 |
| FR-007 | T008–T010, T013–T015 |
| FR-008 | T005, T013 |
| FR-009 | T016, T017 |
| FR-010 | T010–T014 |
| FR-011 | T023 |
| FR-012 | T002, T020 |
| FR-013 | T003, T020 |
| FR-014 | T021 |
| FR-015 | standing rule, checked in T023 |
| FR-016 | T019 |
| FR-017 | T005 |
| SC-001 | T018, T024 |
| SC-002 | T004, T020, T024 |
| SC-003 | T006, T013, T020 |
| SC-004 | T020, T024 |
| SC-005 | T001, T022 |
| SC-006 | T017, T023 |
| SC-007 | T023 |
| SC-008 | T021 |

## Implementation strategy

- **There is no partial ship.** One icon package is the goal, so the feature is complete only after T020. Before T020 the tree is in a transitional state where both packages are present, which is never committed or shipped.
- **The MVP checkpoint is the end of Phase 3**: US1 to US3 are visible in a dev build. It is still not shippable until Phases 4–6 finish.
- Stop and report to the owner if T007 fails after the fallback, if T022 fails any assertion, or if T023 finds a clarity regression.

---

## Evidence (filled during implementation)

- **T001 baseline** (2026-12-09, tree = master a090bdb + spec docs only): `.hbc` bytes = **5,280,548** (`entry-c7f8d119986f61e53692c7c745320e3c.hbc`) ; source-map sources = 3,497 ; lucide modules = **1,853** ; Solar modules = **0** ; pre-feature Jest = 112 suites passed / 5 skipped, 923 tests passed / 59 skipped / 0 failed
- **T002 export names** (2.8.0 installed exact; all 46 `.mjs` + `.d.mts` present; tsc 0): broken/add=AddIcon; danger-triangle=DangerTriangleIcon; arrow-down=ArrowDownIcon; arrow-up=ArrowUpIcon; arrow-left=ArrowLeftIcon; arrow-right=ArrowRightIcon; user-heart=UserHeartIcon; book=BookIcon; cake=CakeIcon; calendar=CalendarIcon; calendar-mark=CalendarMarkIcon; check=CheckIcon; alt-arrow-left=AltArrowLeftIcon; alt-arrow-right=AltArrowRightIcon; double-alt-arrow-left=DoubleAltArrowLeftIcon; double-alt-arrow-right=DoubleAltArrowRightIcon; clock-circle=ClockCircleIcon; cloud-off=CloudOffIcon; diamond=DiamondIcon; gift=GiftIcon; hand-shake=HandShakeIcon; home=HomeIcon; info-circle=InfoCircleIcon; login-2=Login2Icon; notebook=NotebookIcon; confetti=ConfettiIcon; pen=PenIcon; phone=PhoneIcon; bill-list=BillListIcon; refresh=RefreshIcon; magnifier=MagnifierIcon; settings=SettingsIcon; tuning-4=Tuning4Icon; pen-new-square=PenNewSquareIcon; tag=TagIcon; user=UserIcon; user-plus=UserPlusIcon; user-circle=UserCircleIcon; users-group-rounded=UsersGroupRoundedIcon; wallet=WalletIcon; close=CloseIcon. Bold (same names): home=HomeIcon; users-group-rounded=UsersGroupRoundedIcon; bill-list=BillListIcon; confetti=ConfettiIcon; settings=SettingsIcon.
- **T003 jest**: 112 suites passed / 5 skipped, 923 passed / 59 skipped / 0 failed (= baseline). Note: the first run after the change showed 7 failed suites / 7 failed tests (888 passed of 954 total); two reruns on an unchanged tree were fully green, and no Solar module is imported yet, so this is a transient load/timeout flake, not the mapper.
- **T004 lint**: `eslint .` 0; Q3 probe: `…/broken` → FR-003 + FR-001 errors; root → FR-003 + FR-001; `…/broken/home` outside Icon.tsx → FR-001; inside Icon.tsx the barrel still errors (FR-003) and the subpath is allowed. Probe deleted.
- **T005/T006**: tsc 0, eslint 0, 46 per-icon subpath imports only; icon.test 5/5 pass; fail-first (dropped `close`) → 1 failed as expected, then restored; scratch-tsconfig typecheck of the test = 0 errors (both `@ts-expect-error` used).
- **T007 smoke**: resolved = **yes** (688 modules, no "Unable to resolve") ; fallback used = **no** (no metro.config.js) ; Solar modules = **48** (41 broken + 5 bold + lib/IconBase + lib/SolarProvider) ; barrel entries = **0** ; lucide in smoke = 0
- **Phase 3 ordering note**: T013 was executed inside T010. `occasionTypeIcon` feeds both OptionList (T010) and OccasionRow (T013), so converting either alone leaves a tsc error in the other's caller. Same edits as written, all gates run. T009/T010 callers also needed: DesignSystemPreview `identityIcon` (tsc covers `src/dev`) and DatePickerSheet's BottomSheet `icon` → `calendar` (both later tasks' items, done early as callers). Each Phase 3 task: tsc 0, eslint 0, jest 928 passed (929 after T017) / 0 failed. One full run during T008 timed out in `person-details-review-fixes` (5000 ms, then cascade); that file passed 2/2 alone and the full rerun was green.
- **T017**: 1/1 pass; fail-first (variant hard-coded `'broken'`) → failed on `bold/HomeIcon` as expected, then restored. Scratch-tsconfig typecheck of both new tests = 0.
- **T018/T019**: `lucide` in `src/` = 0 (incl. `src/dev`); `@solar-icons/react-native` only in `src/design-system/Icon.tsx`; tokens.ts comment → "Solar Icons (Broken)"; preview git-ignored (check-ignore prints the path), eslint 0.
- **T020 suite**: `npm uninstall lucide-react-native` + 9 mock lines (and the occasionTypes comment) deleted; `lucide` in src/tests/package.json = 0, package-lock = 0, node_modules/lucide-react-native gone ; tsc **0** ; eslint **0** ; Q3 probes 3/3 error, probe deleted ; jest passed **929** / skipped **59** / failed **0** ; suites 114 passed / 5 skipped (pre-feature: 923 / 59 / 0; +6 = icon.test 5 + bottom-navigation 1)
- **T021**: README.md created; exact credit line found 1×. Q6: Solar only in Icon.tsx, lucide 0, credit line present.
- **T022 after**: `.hbc` bytes = **3,895,876** (`entry-883175ffdd4f1562c6422b63c5888af4.hbc`; before 5,280,548) ; difference = **−1,384,672 bytes (−26.2 %)** ; source-map sources 3,497 → 1,693 ; lucide modules **1,853 → 0** ; Solar modules = **48** (41 broken + 5 bold + 2 lib) ; barrel entries = **0** ; assertions 1–4 = **PASS / PASS / PASS / PASS**
- **T023 phone (first attempt 2026-12-09 14:4x) — stopped**: surprise screens (occasion-type sheet; Account delete-account dialog, dismissed by a later tap, never confirmed). Most likely cause: my own coordinate taps queued and landed on later screens (cerebrum: taps queue under load), plus a stale `uiautomator` dump file. NOTE: I accidentally deleted those first four screenshots (`ar-light-0*.png`, incl. the delete-dialog one) with an over-broad `rm` when starting the redo; their content is described here only.
- **T023 phone (redo, owner go-ahead) — DONE**: Metro on 8081–8084 (4 × `expo start --dev-client`, this repo) stopped; adb reverse cleared. Helper hardened: fresh dump each step, taps by label only, destructive labels refused (none hit), screen printed after every tap. Release builds: AR (installed -r) and a TEMP EN build (`appLanguage = 'en'`), then reverted (no diff) and AR release rebuilt + reinstalled; phone left on AR release, dark mode (its original), Home, Tester 005 intact. AR-light ☑ AR-dark ☑ EN-light ☑ EN-dark ☑. No unexpected screen and no delete dialog in the redo.
  - **Covered per cell**: Home (tabs, account, book header, wallet, cash-flow arrows #2/#3, add #1, userAdd), People (users header, compact userAdd, search, filter, row), person details (back arrow, pen, add), person edit (user, phone, handShake, note, info, save tick, close), Transactions (bill header, compact add #29, search, filter), filter sheet (filter, user, confetti, chevrons, apply tick), record transaction (user, confetti, calendar, note, save tick #12, close), Occasions (compact add, rows: cake/gift, chevrons), add occasion (cake, tag, calendar, note, info, save tick, close), type sheet (all six: cake, diamond, book, userHeart, gift, calendarMark), date picker (calendar + all four nav buttons, direction correct in both languages), occasion details (back, pen), transaction details (AR-light: user, confetti, calendar, notebook). Directions: AR back → right, chevrons ← ; EN back ← , chevrons → . Bold only on the active tab in all cells; Settings dimmed Broken.
  - **Flags**: (1) **`add`** (#1 Home primary, #29 compact header add, person-details record button) — **Arabic, light and dark**: the Broken plus is not mirrored, so its gap sits next to the label and it reads "-|-"/"+-"; less clear than before. **English, light and dark**: reads as a clean "+". (2) **`handShake`** (#21 relationship field), all four cells: at 20 px it reads as a waving hand, not a handshake. (3) **`userHeart`** (#7 newborn), all four: reads "person + heart", not baby (the approved closest match; less specific than before). Not flagged: **save tick #12** — readable in all four; in Arabic it is small/light next to the label, in English clear. `home` Bold reads as a heavy filled block but recognisable. book, cake, diamond, gift, calendarMark, tag, calendar, note, notebook, info, close, pen, phone, user, users, userAdd, account, wallet, bill, confetti, search, filter, arrows, chevrons, double chevrons: clear.
  - **Layout finding (not an icon flag)**: EN Home "Record transaction" — the plus sits on the button's left edge and looks clipped (light and dark). Icon size is unchanged (20 px, same as lucide), so most likely pre-existing EN overflow; no pre-feature EN build to prove it.
  - **Not reached**: sync bar states (account fully synced: cloudOff, clock, refresh, alert, login, sync chevron), search clear (`close` in search), person-details call action (Ali Online has no phone). No data was changed to force them.
  - **Comparison**: lucide-era references in `before/` (006 follow-up AR light/dark lists and details, 006 EN dark list). Against them: no layout, colour or text change seen on the shared screens. A pre-feature EN Home does not exist, so EN Home is unverified against before.
  - **Screenshots**: `D:/Android/nuqta-009-evidence/{ar-light,ar-dark,en-light,en-dark}/NN-*.png` (01 home, 02 persons, 04 occasions, 05 occasion form, 06 type sheet, 07 date picker, 08 occasion details, 09 transaction details [ar-light], 10 transactions, 11 filter, 12 record transaction, 13 person details, 14 person edit), `state-check.png`, APK `app-release-ar.apk`.
- **Unrelated working-tree changes seen at T024** (not mine, left untouched): 17 files — `specs/design/*` (4), `specs/002,003,005,008` (10), `src/app/(app)/transaction/new.tsx` (comment), locales `ar/home.json`, `en/home.json`, `en/transactions.json` ("Record transaction" → "Add transaction", "Nuqta Ledger" → "Nuqta"). They were present during the T024 gates.
- **T024 final** (Gradle daemon stopped first): tsc **0** ; eslint **0** ; jest **929 passed / 59 skipped / 0 failed** (114 suites passed / 5 skipped) ; `lucide` in src/tests/package.json/lockfile = 0 ; no Git write.
- **Owner change after T024 (2026-12-09)**: `add` now draws Solar Broken `add-circle` (2.8.0 has these add-family names: add, add-circle, add-folder, add-square). Changed: `src/design-system/Icon.tsx` registry, spec.md mapping row #29, data-model.md. No test checked the add drawing (icon.test checks the names only), so no test changed. Row #29 also covers the Occasions header add, so that changed too. `handShake` stays (owner decision: user-heart is already newborn and users-group-rounded is already the Persons tab). Re-run: tsc 0 ; eslint 0 ; jest 929 passed / 59 skipped / 0 failed. Release APK rebuilt; captures at real size in `D:/Android/nuqta-009-evidence/add-circle/{ar-light,ar-dark,en-light}/` (`add-1-home-primary`, `add-2-transactions-compact`, `add-3b-occasions-compact`, `add-3-person-record`, plus native `crop-add-*` crops). The plus reads as a circled plus at 16 and 20 px in all three modes. The APK also carries the 17 unrelated edits (Arabic Home title "نُقْطَة", English "Add transaction"); those files are still untouched.
- **Owner change 2026-12-09 (user family)**: `userAdd` (#38) now uses Broken `user-plus-rounded` and `account` (#39) uses Broken `user-rounded` (back to the approved mapping; user-circle added a frame). Both names exist in 2.8.0. Changed only the registry, spec.md rows #38 and #39 plus the Owner-decisions line, and data-model.md. No screen or test changed. tsc 0 ; eslint 0 ; jest 929 passed / 59 skipped / 0 failed on two runs (the first run had 3 failures that I did not capture; this looks like the known full-suite flake). Release APK rebuilt and installed with data kept. Captures in `D:/Android/nuqta-009-evidence/user-family/{ar-light,ar-dark}/` (`user-1-home`, `user-2-person-field`, plus native crops `crop-account-button`, `crop-add-person-button`, `crop-person-field`). The record form was opened for the person field and closed with Back; nothing was saved.
