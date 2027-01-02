---
description: 'Task list for 015 Import from a sheet (retroactive)'
---

# Tasks: Import from a sheet (CSV and Excel)

**Input**: Design documents from `specs/015-sheet-import/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** T001 to T018 describe code that exists on `feature/019-import-tabs` at `0e0a9c3`. T020 to T030 were added to it at `0d07f64`. `[x]` means the code exists, not that it was tried on a phone. The tasks for tabs and people with no amount are in [spec 019](../019-import-tabs/tasks.md). The open tasks belong to other branches.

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

## Phase 10: Findings, before PR #212 and PR #215 merge

The lone `£` and every finding that needs no new sentence. By the owner's decision of 2027-01-02, all 17 go in before the merge; the rest are in Phase 11. They are fixed on `feature/019-import-tabs`, at `0d07f64`, and not on `feature/015-sheet-import`. Each fix has a test that fails without it, in `tests/unit/sheetImport/findings.test.ts`, `tests/unit/sheetImport/editItemSheet.test.tsx` or `tests/integration/settings/sheet-import-screen.test.tsx`. Three parts of T030 have none, because nothing in them can be run: the README, the comment and the service's imports.

- [x] T020 [US2] Finding 1: a date that couldn't be read stays flagged until one is picked, also when the amount is unreadable, in `src/features/sheetImport/EditItemSheet.tsx` and `src/features/sheetImport/plan.ts`
- [x] T021 [US2] Finding 2: an Excel amount formatted in another currency is refused like `$100` typed as text, a lone `£` included and `E£` not, in `src/features/sheetImport/xlsxReader.ts`
- [x] T022 [US2] Finding 3: with a filter on, "Add" only clears the filter, and the next press adds, in `src/app/(app)/sheet-import.tsx`
- [x] T023 [US2] Finding 4: editing a row the user unticked leaves it unticked, in `src/features/sheetImport/EditItemSheet.tsx`
- [x] T024 [US1] Finding 5: a hand-made tab with a total or count header isn't taken for Nuqta's People tab, in `src/features/sheetImport/workbookTables.ts`
- [x] T025 [US2] A lone `£` is refused like `$`, and `E£` is still read as Egyptian pounds, in `src/features/sheetImport/plan.ts`. `tests/unit/sheetImport/plan.test.ts` no longer expects the opposite
- [x] T026 [US4] Findings 6 and 9, and the part of 14 about people with no amount: people brought by an unticked tab, details lost with a corrected name, and names or notes that are too long, in `src/features/sheetImport/tabs.ts`, `src/features/sheetImport/workbookTables.ts`, `src/features/sheetImport/occasions.ts` and `src/features/sheetImport/plan.ts`
- [x] T027 [US6] Findings 7 and 16: out-of-range dates and the 1904 setting, in `src/features/sheetImport/xlsxReader.ts`
- [x] T028 [US2] Findings 8 and 12: headers that are years, and the total's warning, in `src/features/sheetImport/plan.ts`
- [x] T029 [US4] Findings 10 and 11: empty occasions, and leaving with edited rows, in `src/app/(app)/sheet-import.tsx` and `src/features/sheetImport/occasions.ts`
- [x] T030 Finding 17, all but its message: the unnamed column, the count of rows, CSV and Excel named together, and the service's imports, in `src/app/(app)/sheet-import.tsx`, `src/features/sheetImport/ColumnsStep.tsx`, `src/services/sheetImport/sheetImportRepository.ts`, `src/services/sheetImport/recordedKey.ts`, `src/lib/search.ts` and `README.md`

## Phase 11: Findings that wait for their wording, before the same merge

Each needs the owner's approval of its sentence in the [spec](spec.md#waiting-for-the-owner), and comes with a test. They share the locale files, so they aren't marked [P].

- [ ] T032 [US4] Finding 13: say that an occasion's date couldn't be read, in `src/features/sheetImport/workbookTables.ts`, `src/features/sheetImport/occasions.ts`, `src/features/sheetImport/ChooseOccasionsSheet.tsx` and `src/i18n/locales/{ar,en}/settings.json`
- [ ] T033 [US4] Finding 14, the rest: say which detail of a person or an occasion is left out, in `src/features/sheetImport/plan.ts`, `src/features/sheetImport/ReviewStep.tsx`, `src/features/sheetImport/ChooseOccasionsSheet.tsx` and `src/i18n/locales/{ar,en}/settings.json` (after T032)
- [ ] T034 [US5] Finding 15: "Needs fixing" in place of "Failed", in `src/features/sheetImport/SummaryStep.tsx` and `src/i18n/locales/{ar,en}/settings.json`
- [ ] T035 [US6] Finding 17, the message: don't blame the people when something else can't be read, in `src/i18n/locales/{ar,en}/settings.json`

## Phase 12: After the merge

- [ ] T031 Once #212 and #215 are merged, check the documents in `specs/015-sheet-import/` against what shipped, T032 to T035 included, then open its pull request

## Dependencies & Execution Order

- T001 to T018 and T020 to T030 are done. T002 to T004 come before every story; US2 to US5 build on US1.
- T032 to T035 wait for the owner's approval of the wording, and come before #212 and #215 merge. Only T033 needs another of them.
- T019 needs the files on the phone. It can start now, and the sentences of T032 to T035 are checked once they are built.
- T031 keeps its number but comes last: it needs the merge.

## Implementation Strategy

The feature is complete, so there is no first version to plan. Phases 10 and 11 go out with #212 and #215.
