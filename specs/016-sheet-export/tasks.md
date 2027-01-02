---
description: 'Task list for 016 Export to a sheet (retroactive)'
---

# Tasks: Export to a sheet (Excel)

**Input**: [spec.md](spec.md) and [plan.md](plan.md)

> **Retroactive task list.** Tasks T001 to T019 describe work that is already on `master` at `16be84a`. They are grouped by user story, not in the order the work was done. `[X]` means the code exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. The open tasks are T020 to T029, and none belongs to this branch.

**Tests**: The test files named here exist.

## Format: `[ID] [Story] Description (pull requests)`

The stories are the spec's: US1 save, US2 read the file, US3 share and open, US4 change the folder or recover.

---

## Phase 1: Setup

- [x] T001 Packages `fflate` and `expo-sharing` in `package.json` (#89)
- [x] T002 Native module that asks Android for a folder's name: `modules/folder-name/` (#193)

---

## Phase 2: Foundational

**Purpose**: The parts every story uses.

- [x] T003 Excel writer in `src/features/sheetExport/xlsxWriter.ts`: real numbers and dates, text that never runs as a formula, a fixed header with filters, right to left (#89)
- [x] T004 Read the notebook, and the error type, in `src/services/sheetExport/sheetExportService.ts` (#89, #149)
- [x] T005 No restart under the folder picker or the share sheet: `src/lib/systemScreen.ts`, used in `sheetExportService.ts` (#143, #144)

---

## Phase 3: User Story 1 - Save the notebook as an Excel file (Priority: P1)

- [x] T006 [US1] Settings row under "Your data", with "Nothing to export yet" for an empty notebook: `src/app/(app)/(tabs)/settings.tsx`, `useNotebookExport` in `src/features/sheetExport/NotebookSheet.tsx` (#89)
- [x] T007 [US1] Check for records without reading them: `hasRecords` in `src/services/db/localStore.ts` (#178)
- [x] T008 [US1] Pick a folder once, remember it, and save a new file every time: `exportNotebook` in `sheetExportService.ts`, `src/features/sheetExport/exportFolder.ts` (#89)
- [x] T009 [US1] Saving sheet with three steps that fade into the result: `NotebookSheet.tsx` (#89, #190)
- [x] T010 [US1] Tests: `tests/unit/sheetExport/exportSheet.test.ts`, `hasRecords.test.ts`, `tests/integration/settings/notebook-sheet.test.tsx`

---

## Phase 4: User Story 2 - Read the file outside the app (Priority: P1)

- [x] T011 [US2] Transactions and People tabs in the app's language, with totals: `src/features/sheetExport/notebookExport.ts` (#89)
- [x] T012 [US2] Occasions tab, with each transaction's occasion date and number: `notebookExport.ts` (#149; the type column removed in #201)
- [x] T013 [US2] Tests: `tests/unit/sheetExport/notebook.test.ts`, with the files saved by LibreOffice in `tests/fixtures/sheetExport/`

---

## Phase 5: User Story 3 - Share or open the saved file (Priority: P2)

- [x] T014 [US3] Share a copy from the cache and delete it afterwards: `shareNotebook`, `clearShareCopies` in `sheetExportService.ts` (#89)
- [x] T015 [US3] Open the file, or say that no app can: `canOpenNotebook`, `openNotebook` in `sheetExportService.ts` (#89)
- [x] T016 [US3] Tests: the buttons, and the cases with no share module or no app for Excel, in `notebook-sheet.test.tsx`. The copy in the cache has no test

---

## Phase 6: User Story 4 - Change the folder or recover from a failure (Priority: P2)

- [x] T017 [US4] "Change", "Try again" and "Pick another folder": `NotebookSheet.tsx`, `exportNotebook` (#89)
- [x] T018 [US4] The folder's name on screen: `folderName`, `folderLine` in `exportFolder.ts` (#89, #188, #193)
- [x] T019 [US4] Tests: folder and failure cases in `exportSheet.test.ts`, `notebook.test.ts` and `notebook-sheet.test.tsx`

---

## What was tried on a phone

| Behaviour                                            | Status                                                      | Source            |
| ---------------------------------------------------- | ----------------------------------------------------------- | ----------------- |
| Exporting to Documents on 1.2.0                      | Done                                                        | Owner, 2027-01-02 |
| Export and import round trip without the type column | Done                                                        | #201              |
| The name of a folder picked from Downloads (#193)    | Not confirmed; to be checked before the next release (T028) | Owner, 2027-01-02 |
| The findings                                         | Not tried                                                   | Spec              |

---

## Follow-up: other branches and pull requests

Not to be done on `feature/016-sheet-export`. The finding numbers are those of the spec's [Findings](spec.md#findings), which give the details. How to do each one is decided in its own branch.

### Pull request A: saving and its failures

- [ ] T020 Finding 1: the saving sheet gets stuck when the remembered folder fails and the picker is closed (`src/features/sheetExport/NotebookSheet.tsx`, `src/services/sheetExport/sheetExportService.ts`)
- [ ] T021 Finding 2: closing the picker after a failure shows "Saving your notebook" (`NotebookSheet.tsx`)
- [ ] T022 Finding 3: a full phone is not explained, and an empty file can be left behind (`sheetExportService.ts`, `NotebookSheet.tsx`, `src/i18n/locales/{ar,en}/settings.json`)

### Pull request B: privacy

- [ ] T023 Finding 5: the policy inside the app mentions the export, in both languages (`src/features/settings/privacyPolicy.ts`). Its web page is T029
- [ ] T024 Finding 6: "Delete account" removes the share copy (`src/services/backup/eraseDevice.ts`)

### Later changes, not yet placed in a pull request

- [ ] T025 Amend Principle IV so that data may leave the phone in a file the user exports or sends (`.specify/memory/constitution.md`, with its version and history)
- [ ] T026 Say in the "Delete account" sheet that exported files stay where they were saved (`src/i18n/locales/{ar,en}/settings.json`, `src/app/(app)/(tabs)/settings.tsx`)
- [ ] T027 Name the currency in the exported file, outside the column headers, and keep the import reading it (`src/features/sheetExport/notebookExport.ts`; tests with `src/features/sheetImport/workbookTables.ts`)

### Checks and the web page

- [ ] T028 Before the next release: the phone tester exports to a folder inside Downloads and checks that its real name shows
- [ ] T029 Before publishing on Google Play: bring the policy's web page in line with T023

Finding 4 stays open, and is decided with the import's fixes. Findings 7 to 10 stay listed in the spec, with no fix planned.

## Dependencies

T001 to T019 are done. T029 needs T023. The other open tasks do not depend on each other, but T020 to T022 change the same files and go together.
