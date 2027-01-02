# Implementation Plan: Export to a sheet (Excel)

**Branch**: `feature/016-sheet-export` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/016-sheet-export/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `16be84a`, not work to be done. The only open work is the follow-up at the end, which belongs to other branches. The choices behind the code are in [research.md](research.md).

## Summary

The export reads every record from the notebook, arranges them as tables, writes those tables as an Excel file in memory, and saves the file in a folder the user picked. All of it runs on the phone, in TypeScript. Native code is used only for the folder picker, saving, sharing, opening, and asking for the folder's name.

| Topic             | How it works today                                                                                                    | Where                                      |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Anything to save? | One `EXISTS` query, asked again each time Settings comes into view                                                    | `localStore.ts` (`hasRecords`)             |
| Reading           | Three reads at the same time: people, transactions with their names, occasions                                        | `sheetExportService.ts` (`readExportData`) |
| Tables            | Pure functions. Totals are `bigint`; amounts stay in piasters until they are written                                  | `notebookExport.ts`                        |
| Excel file        | The app's own small writer, zipped with `fflate`. It loads only when an export runs. Text is written as text cells    | `xlsxWriter.ts`                            |
| Folder            | Android's picker through `expo-file-system`, which keeps access to the folder. The address is saved once a save works | `sheetExportService.ts`, `exportFolder.ts` |
| Folder's name     | Asked from Android through a local native module, otherwise read from the address                                     | `modules/folder-name/`, `exportFolder.ts`  |
| A new file        | `createFile`; Android adds " (1)" when the name is taken                                                              | `sheetExportService.ts` (`writeInto`)      |
| Share             | `expo-sharing`, with a copy in the cache. The button is hidden in a build without the module                          | `sheetExportService.ts` (`shareNotebook`)  |
| Open              | `expo-file-system`'s preview, after asking whether any app can open the file                                          | `sheetExportService.ts` (`openNotebook`)   |
| Updates           | The folder picker and share sheet are marked as the app's own screens, so a ready update does not restart the app     | `src/lib/systemScreen.ts`                  |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58; Kotlin for the folder-name module

**Primary Dependencies**: `fflate` 0.8.4 (zip), `expo-file-system` ~58.0.18, `expo-sharing` ~58.0.25, `libphonenumber-js`, AsyncStorage, TanStack Query 5

**Storage**:

| What              | Where                                                                        |
| ----------------- | ---------------------------------------------------------------------------- |
| Records           | SQLite, read only                                                            |
| Remembered folder | AsyncStorage, `nuqta.exportFolder`                                           |
| Exported file     | The user's folder                                                            |
| Share copy        | `notebook-share` in the app's cache, deleted at the next share or on closing |

**Testing**: Jest. The service tests run on real SQLite with a simulated folder, and read the file back through the import. Two fixtures were saved again by LibreOffice. The Kotlin module has no automated tests.

**Target Platform**: Android; Arabic (RTL) and English; light and dark

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`, with local native modules in `modules/`)

**Performance Goals**: No target was recorded. Each step stays on screen for at least 700 ms, so the result shows after about 2.1 seconds even when the save is faster (#190).

**Constraints**:

- It works with no connection.
- The whole file is built in memory, and stays there while the saved sheet may still share it.
- The import reads this file, so a change to tab names, headers, the order of the rows or the form of a phone number must be checked against `workbookTables.ts`, `plan.ts` and `sheetImportRepository.ts`.
- A change to the folder-name module or `expo-sharing` needs a new APK. The TypeScript side can go out as an OTA update.

**Scale/Scope**: 4 feature files, 1 service file, 1 native module, and one row in Settings

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same. The two principles not met are explained in Complexity Tracking._

| Principle               | Status                | Notes                                                                                                                                                       |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 016 records it afterwards.                                                                          |
| II. Simplicity          | Met                   | A writer that does only what the export needs, and one small package for the zip.                                                                           |
| III. Domain Correctness | Met                   | Totals are worked out from the transactions, in `bigint`.                                                                                                   |
| IV. Security            | Not met as written    | It allows data to leave the phone only through the Drive backup. The owner will amend it (see Follow-up). Files go only where the user saves or sends them. |
| V. Design System        | Met                   | Shared `BottomSheet`, `Button`, `Card`, `FadeIn`, `Icon`, `IconWords` and `SettingsRow`.                                                                    |
| VI. Arabic/RTL          | Met                   | Screen texts are in `ar/settings.json` and `en/settings.json`. The file's own words are in `NOTEBOOK_COPY`, in both languages.                              |
| VII. Tests              | Met, with a gap       | The file, the folder handling and the sheet's states are tested. Closing the folder picker after a failure is not (Findings 1 and 2).                       |
| VIII. Boundaries        | Met, with a deviation | The screen uses a hook, and the service reads the store. The service also takes functions from the feature folder, the opposite of the usual direction.     |
| IX. Scope               | Met                   | No server and no scheduled export.                                                                                                                          |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                                                         |

## Project Structure

### Documentation (this feature)

```text
specs/016-sheet-export/
├── spec.md
├── plan.md                  # this file
├── research.md              # the technical choices and their sources
├── data-model.md            # what is read, kept and shown
├── contracts/workbook.md    # the exported file, tab by tab
├── quickstart.md            # how to check it
├── checklists/export.md     # for the reviewer
└── tasks.md
```

### Source Code (repository root)

```text
modules/folder-name/             # native: the name Android shows for a folder

src/services/sheetExport/
└── sheetExportService.ts        # read, save, share, open, and the error type

src/features/sheetExport/
├── NotebookSheet.tsx            # the hook behind the Settings row, and the sheet
├── notebookExport.ts            # the tabs, their rows and words, the file name
├── xlsxWriter.ts                # tables to the bytes of an .xlsx file
└── exportFolder.ts              # remembered folder, folder and file names on screen

src/app/(app)/(tabs)/settings.tsx    # the row, under "Your data"
src/services/db/localStore.ts        # hasRecords, list, listTransactionsWithNames
src/lib/systemScreen.ts              # no restart under the app's own screens
src/lib/phone.ts                     # local or international phone format
src/i18n/locales/{ar,en}/settings.json   # sheetExport.*

tests/unit/sheetExport/          # exportSheet, notebook, hasRecords
tests/integration/settings/      # notebook-sheet, and a round trip in sheet-import-screen
tests/fixtures/sheetExport/      # files saved again by LibreOffice, Arabic and English
```

**Structure Decision**: The existing layers. Settings uses `useNotebookExport`, which calls `sheetExportService.ts`. Only the service reads the store or writes files.

## How the main flows run

**Export with a remembered folder**: read → build the file → save in the folder → saved sheet. When the save fails: forget the folder → open the picker → read and build again → save there.

**Export with no folder, or "Change"**: open the picker → read → build → save → remember the folder. Closing the picker ends the export with no result.

**"Try again" after a failed save**: the same folder, with no picker, when it still exists. Otherwise it goes on as an ordinary export.

**What the sheet shows**: the service reports each step as it starts. The first one opens the sheet. Each line stays for its 700 ms, then the sheet changes to saved or failed. A closed picker reports no result, which is the cause of Findings 1 and 2.

### Errors

| Code           | When                                                           | What the user sees                                                                   |
| -------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `read_failed`  | The notebook could not be read, or the file could not be built | "Nuqta couldn't read your notebook", with "Try again"                                |
| `write_failed` | The picker failed, or saving in the chosen folder failed       | "Not saved in …", with "Pick another folder", and "Try again" when a folder is known |
| (none)         | Saving in the remembered folder failed                         | The folder picker opens, with no message                                             |
| (none)         | The user closed the picker                                     | Nothing, except after a failure (Findings 1 and 2)                                   |

None of them is reported to Sentry (Finding 8).

## Complexity Tracking

| Deviation                                     | Why it exists                                                                              | Simpler alternative                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------- |
| Principle I: built without a spec             | No reason found. It was built through pull requests                                        | None now; spec 016 records it               |
| Principle IV: data leaves the phone by export | The user asks for it each time. The constitution was not updated when the export was added | None; the owner will amend the constitution |
| A native module only to read a folder's name  | `expo-file-system` reads the name from the address, which is a number for Downloads (#193) | "The folder you picked", as #188 did        |

## Follow-up (not part of this branch)

These are the owner's decisions of 2027-01-02. The fixes are tasks T020 to T024 in [tasks.md](tasks.md), and how to do each one is not decided here.

- **One pull request**: findings 1, 2 and 3.
- **Another pull request**: findings 5 and 6. Finding 5 changes the policy inside the app only. The web page waits until before the app is published on Google Play, so until then the two will differ. The note at the top of `privacyPolicy.ts`, which says to change them together, must allow for that.
- **Later changes, not yet placed in a pull request**: the constitution's Principle IV, the line about exported files in the "Delete account" sheet, and the currency in the file.
- **Before the next release**: the phone tester exports to a folder inside Downloads and checks its name.
- **With the import's fixes**: a decision on finding 4. Finding 7 was fixed with them in #212 (task T026).
