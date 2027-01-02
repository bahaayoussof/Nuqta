---
description: 'Task list for 016 Export to a sheet (retroactive)'
---

# Tasks: Export to a sheet (Excel)

**Input**: Design documents from `specs/016-sheet-export/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/workbook.md](contracts/workbook.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T019 describe work that is already on `master` at `16be84a`. They are grouped by user story, not in the order the work was done. `[X]` means the code exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. The only open tasks are T020 to T024, the fixes the owner chose, and they belong to other branches.

**Tests**: The test files named here exist.

## Format: `[ID] [P?] [Story] Description with file path (pull requests)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 save, US2 read the file, US3 share and open, US4 change the folder or recover.

---

## Phase 1: Setup

- [x] T001 Packages `fflate` and `expo-sharing` in `package.json` (#89)
- [x] T002 Native module that asks Android for a folder's name, in `modules/folder-name/` (#193)

---

## Phase 2: Foundational

**Purpose**: The parts every story uses.

- [x] T003 Excel writer in `src/features/sheetExport/xlsxWriter.ts`: real numbers and dates, text that never runs as a formula, a header row that stays in view with filters, right to left (#89)
- [x] T004 Read the notebook with no connection, and the error type, in `src/services/sheetExport/sheetExportService.ts` (#89, #149)
- [x] T005 No restart under the folder picker or the share sheet, in `src/lib/systemScreen.ts` and `src/services/sheetExport/sheetExportService.ts` (#143, #144)

---

## Phase 3: User Story 1 - Save the notebook as an Excel file (Priority: P1)

**Goal**: One tap in Settings saves the whole notebook in a folder the user picked.

**Independent Test**: Steps 1 and 2 of [quickstart.md](quickstart.md).

- [x] T006 [US1] Settings row under "Your data", with "Nothing to export yet" for an empty notebook, in `src/app/(app)/(tabs)/settings.tsx` and `src/features/sheetExport/NotebookSheet.tsx` (#89)
- [x] T007 [US1] Check for records without reading them: `hasRecords` in `src/services/db/localStore.ts` (#178)
- [x] T008 [US1] Pick a folder once, remember it, forget it with "Delete account", and save a new file every time, in `src/services/sheetExport/sheetExportService.ts` and `src/features/sheetExport/exportFolder.ts` (#89)
- [x] T009 [US1] Saving sheet with three steps, announced to a screen reader, that fades into the result, in `src/features/sheetExport/NotebookSheet.tsx` (#89, #190)
- [x] T010 [US1] Tests in `tests/unit/sheetExport/exportSheet.test.ts`, `tests/unit/sheetExport/hasRecords.test.ts` and `tests/integration/settings/notebook-sheet.test.tsx`

---

## Phase 4: User Story 2 - Read the file outside the app (Priority: P1)

**Goal**: A file that reads well in Google Sheets, Excel and LibreOffice, and that the import can read back.

**Independent Test**: Steps 3, 6 and 7 of [quickstart.md](quickstart.md), against [contracts/workbook.md](contracts/workbook.md).

- [x] T011 [US2] Transactions and People tabs in the app's language, with totals, in `src/features/sheetExport/notebookExport.ts` (#89)
- [x] T012 [US2] Occasions tab, with each transaction's occasion date and number, in `src/features/sheetExport/notebookExport.ts` (#149; the type column removed in #201)
- [x] T013 [US2] Tests in `tests/unit/sheetExport/notebook.test.ts`, with the files saved by LibreOffice in `tests/fixtures/sheetExport/`

---

## Phase 5: User Story 3 - Share or open the saved file (Priority: P2)

**Goal**: Send or open the file from the saved sheet.

**Independent Test**: Steps 3 and 4 of [quickstart.md](quickstart.md).

- [x] T014 [US3] Share a copy from the cache and delete it afterwards, in `src/services/sheetExport/sheetExportService.ts` (#89)
- [x] T015 [US3] Open the file, or say that no app can, in `src/services/sheetExport/sheetExportService.ts` (#89)
- [x] T016 [US3] Tests for the buttons, and for no share module or no app for Excel, in `tests/integration/settings/notebook-sheet.test.tsx`. The copy in the cache has no test

---

## Phase 6: User Story 4 - Change the folder or recover from a failure (Priority: P2)

**Goal**: Another folder, or a way forward after a failure.

**Independent Test**: Step 5 of [quickstart.md](quickstart.md), then delete the folder and export again.

- [x] T017 [US4] "Change", "Try again" and "Pick another folder", in `src/features/sheetExport/NotebookSheet.tsx` and `src/services/sheetExport/sheetExportService.ts` (#89)
- [x] T018 [US4] The folder's name on screen, in `src/features/sheetExport/exportFolder.ts` (#89, #188, #193)
- [x] T019 [US4] Tests for folders and failures in `tests/unit/sheetExport/exportSheet.test.ts`, `tests/unit/sheetExport/notebook.test.ts` and `tests/integration/settings/notebook-sheet.test.tsx`

---

## Phase 7: Follow-up, on other branches

Not to be done on `feature/016-sheet-export`. The details are in the spec's [Findings](spec.md#findings), and how to do each one is decided in its own branch.

### Pull request A: saving and its failures

- [ ] T020 Finding 1: the saving sheet gets stuck when the remembered folder fails and the picker is closed, in `src/features/sheetExport/NotebookSheet.tsx` and `src/services/sheetExport/sheetExportService.ts`
- [ ] T021 Finding 2: closing the picker after a failure shows "Saving your notebook", in `src/features/sheetExport/NotebookSheet.tsx`
- [ ] T022 Finding 3: a full phone is not explained, and an empty file can be left behind, in `src/services/sheetExport/sheetExportService.ts`, `src/features/sheetExport/NotebookSheet.tsx` and `src/i18n/locales/{ar,en}/settings.json`

### Pull request B: privacy

- [ ] T023 [P] Finding 5: the policy inside the app mentions the export, in both languages, in `src/features/settings/privacyPolicy.ts`. Not its web page
- [ ] T024 [P] Finding 6: "Delete account" removes the share copy, in `src/services/backup/eraseDevice.ts`

---

## Phase 8: Fixed with the import

- [x] T026 Finding 7: phone numbers stay the same between countries (FR-017), in `src/features/sheetExport/notebookExport.ts` and `src/services/sheetImport/sheetImportRepository.ts`, with tests in `tests/unit/sheetExport/exportSheet.test.ts` (#212)

---

## Recorded for later, not tasks

- **Changes the owner agreed to, not yet placed in a pull request**: Principle IV of the constitution, a line about exported files in the "Delete account" sheet, and the currency in the file (outside the column headers).
- **Before the next release**: the phone tester checks the name of a folder inside Downloads (quickstart step 8).
- **Before publishing on Google Play**: the policy's web page is brought in line with T023.
- **With the import's fixes**: a decision on Finding 4.
- **Fixed with the import's fixes**: Finding 7, which had no fix planned on 2027-01-02 (T026, #212).
- **No fix planned**: Findings 8 to 10.

## What was tried on a phone

| Behaviour                                            | Status        | Source            |
| ---------------------------------------------------- | ------------- | ----------------- |
| Exporting to Documents on 1.2.0                      | Done          | Owner, 2027-01-02 |
| Export and import round trip without the type column | Done          | #201              |
| The name of a folder picked from Downloads (#193)    | Not confirmed | Owner, 2027-01-02 |
| The findings                                         | Not tried     | Spec              |

## Dependencies & Execution Order

- T001 to T019 are done. US1 rests on the Foundational phase and on the tabs of US2. US3 and US4 start from a saved or failed export of US1.
- T020 to T022 change the same files and go together, in order.
- T023 and T024 do not depend on each other or on T020 to T022.

### Parallel example

Pull requests A and B can be worked on at the same time. In B, T023 and T024 touch different files.

## Implementation Strategy

The feature is complete and released, so there is no first version to plan. Of the open work, pull request A comes first, because Finding 1 leaves the user stuck. Each pull request can be released without the other.
