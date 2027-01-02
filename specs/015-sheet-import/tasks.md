---
description: 'Task list for 015 Import from a sheet (retroactive)'
---

# Tasks: Import from a sheet (CSV and Excel)

**Input**: Design documents from `specs/015-sheet-import/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** T001 to T018 describe code that exists on `feature/019-import-tabs` at `0e0a9c3`. `[x]` means the code exists, not that it was tried on a phone. The tasks for tabs and people with no amount are in [spec 019](../019-import-tabs/tasks.md). The open tasks belong to other branches.

**Tests**: The test files named here exist.

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: different files, and no dependency on an unfinished task. Used only on open tasks.
- **[Story]**: US1 bring a list, US2 check and fix, US3 a notebook with records, US4 Nuqta's own file, US5 the result, US6 a bad file.

## Phase 1: Setup

- [x] T001 The screen and its steps in `src/app/(app)/sheet-import.tsx`, and the ways in: `src/app/(app)/(tabs)/settings.tsx`, `src/app/(app)/(tabs)/index.tsx` and `src/features/sheetImport/AddOrImportSheet.tsx` (#38, #134, #136, #152). No restart under the file picker, through `src/lib/systemScreen.ts` (#143, #144)

## Phase 2: Foundational

- [x] T002 CSV reader in `src/features/sheetImport/csv.ts` (#38, #104)
- [x] T003 Excel reader in `src/features/sheetImport/xlsxReader.ts` and `src/features/sheetImport/xlsxSniff.ts` (#89, #158)
- [x] T004 Headers, columns, amounts and dates in `src/features/sheetImport/plan.ts` (#38, #95, #104, #212)

## Phase 3: User Story 1 - Bring an existing list (Priority: P1)

**Goal**: A sheet becomes people and transactions. **Independent Test**: steps 1, 3 and 5 of [quickstart.md](quickstart.md).

- [x] T005 [US1] Columns step in `src/features/sheetImport/ColumnsStep.tsx` (#38, #215)
- [x] T006 [US1] Save everything or nothing in `src/services/sheetImport/sheetImportRepository.ts`, through `src/features/sheetImport/useSheetImport.ts` (#38)
- [x] T007 [US1] Tests in `tests/unit/sheetImport/csv.test.ts`, `tests/unit/sheetImport/plan.test.ts`, `tests/unit/sheetImport/importSheet.test.ts` and `tests/unit/sheetImport/handmadeFiles.test.ts`

## Phase 4: User Story 2 - Check and fix rows (Priority: P1)

**Goal**: Nothing unreadable is saved unseen. **Independent Test**: step 2 of [quickstart.md](quickstart.md).

- [x] T008 [US2] Review groups, filter and the one button in `src/features/sheetImport/ReviewStep.tsx` and `src/app/(app)/sheet-import.tsx` (#112, #175, #215)
- [x] T009 [US2] Edit sheet in `src/features/sheetImport/EditItemSheet.tsx`, with `tests/unit/sheetImport/editItemSheet.test.tsx` (#112, #215)
- [x] T010 [US2] Totals left out and compared, in `src/features/sheetImport/plan.ts` (#38, #212)

## Phase 5: User Story 3 - A notebook with records (Priority: P1)

**Goal**: Nothing is doubled. **Independent Test**: step 4 of [quickstart.md](quickstart.md).

- [x] T011 [US3] Existing people, shared names and recorded transactions in `src/features/sheetImport/plan.ts` (#105, #112)
- [x] T012 [US3] The reads they need in `src/services/sheetImport/sheetImportRepository.ts` (#112)

## Phase 6: User Story 4 - Nuqta's own file (Priority: P2)

**Goal**: The exported file comes back whole. **Independent Test**: steps 6 and 7 of [quickstart.md](quickstart.md).

- [x] T013 [US4] People's details, corrected names and phones in `src/features/sheetImport/workbookTables.ts` and `src/services/sheetImport/sheetImportRepository.ts` (#89, #212)
- [x] T014 [US4] Occasions in `src/features/sheetImport/occasions.ts`, `src/features/sheetImport/ChooseOccasionsSheet.tsx` and `src/features/sheetImport/OccasionChoiceSheet.tsx` (#149)
- [x] T015 [US4] Tests in `tests/unit/sheetImport/occasions.test.ts`, `tests/unit/sheetExport/exportSheet.test.ts` and `tests/unit/sheetExport/notebook.test.ts`

## Phase 7: User Story 5 - See what happened (Priority: P2)

**Goal**: Every row is accounted for. **Independent Test**: step 3 of [quickstart.md](quickstart.md).

- [x] T016 [US5] Counts, table and occasion lines in `src/features/sheetImport/SummaryStep.tsx` (#105, #112, #149)

## Phase 8: User Story 6 - A bad file (Priority: P2)

**Goal**: The user knows what to do next. **Independent Test**: step 8 of [quickstart.md](quickstart.md).

- [x] T017 [US6] Checks and messages in `src/app/(app)/sheet-import.tsx` and `src/i18n/locales/{ar,en}/settings.json` (#104)

## Phase 9: Checks

- [x] T018 The whole flow in `tests/integration/settings/sheet-import-screen.test.tsx`
- [ ] T019 The phone steps of [quickstart.md](quickstart.md), by the phone tester

## Phase 10: Before PR #212 and PR #215 merge

Findings 1 to 5 and the lone `£`, by the owner's decision of 2027-01-02. They are fixed on another branch, not on `feature/015-sheet-import`. Each fix comes with a test that fails without it.

- [ ] T020 Finding 1: a date that couldn't be read stays flagged until one is picked, also when the amount is unreadable, in `src/features/sheetImport/EditItemSheet.tsx` and `src/features/sheetImport/plan.ts`
- [ ] T021 [P] Finding 2: an Excel amount formatted in another currency is refused like `$100` typed as text, a lone `£` included and `E£` not, in `src/features/sheetImport/xlsxReader.ts`
- [ ] T022 [P] Finding 3: with a filter on, "Add" only clears the filter, and the next press adds, in `src/app/(app)/sheet-import.tsx`
- [ ] T023 Finding 4: editing a row the user unticked leaves it unticked, in `src/features/sheetImport/EditItemSheet.tsx` (after T020)
- [ ] T024 [P] Finding 5: a hand-made tab with a total or count header isn't taken for Nuqta's People tab, in `src/features/sheetImport/workbookTables.ts`
- [ ] T025 A lone `£` is refused like `$`, and `E£` is still read as Egyptian pounds, in `src/features/sheetImport/plan.ts` (with T021, after T020). `tests/unit/sheetImport/plan.test.ts:346` expects the opposite today

## Phase 11: Later

Findings 6 to 17. Also on other branches, each with its test.

- [ ] T026 [P] Findings 6, 9, 13 and 14: people brought by an unticked tab, and details that get lost, in `src/features/sheetImport/tabs.ts`, `src/features/sheetImport/workbookTables.ts`, `src/features/sheetImport/occasions.ts` and `src/services/sheetImport/sheetImportRepository.ts` (after T024)
- [ ] T027 [P] Findings 7 and 16: out-of-range dates and the 1904 setting, in `src/features/sheetImport/xlsxReader.ts` (after T021)
- [ ] T028 Findings 8, 12 and 15: headers that are years, the total's warning, and the word "Failed", in `src/features/sheetImport/plan.ts` and `src/i18n/locales/{ar,en}/settings.json` (after T025)
- [ ] T029 Findings 10 and 11: empty occasions, and leaving with edited rows, in `src/app/(app)/sheet-import.tsx` and `src/features/sheetImport/occasions.ts` (after T022 and T026)
- [ ] T030 Finding 17: the small things, in `src/app/(app)/sheet-import.tsx`, `src/features/sheetImport/ColumnsStep.tsx`, `src/services/sheetImport/sheetImportRepository.ts` and `README.md` (after T029)
- [ ] T031 Once #212 and #215 are merged, update the documents in `specs/015-sheet-import/` to what shipped (Findings 1 to 5 and the lone `£`), then open its pull request

## Dependencies & Execution Order

- T001 to T018 are done. T002 to T004 come before every story; US2 to US5 build on US1.
- T020 to T025 come before #212 and #215 merge. T020 is first, because it saves wrong data. T021, T022 and T024 can run beside it: they touch other files.
- T019 needs the files on the phone, and is best done after T020 to T025 and before the merge.
- T031 needs the merge, and doesn't wait for T026 to T030.

## Implementation Strategy

The feature is complete, so there is no first version to plan. Phase 10 goes out with #212 and #215. Each task of Phase 11 can be released alone.
