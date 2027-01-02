# Implementation Plan: Import from a sheet (CSV and Excel)

**Branch**: `feature/015-sheet-import` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/015-sheet-import/spec.md`

> **Retroactive plan.** It describes how the code works on `feature/019-import-tabs` at `e02cbaf`, not work to be done. The tabs and people with no amount have their own [plan](../019-import-tabs/plan.md).

## Summary

One screen walks through file, columns, review and result. Pure functions turn the file into tables, the tables into review rows, and the rows into writes. One repository call saves them in a single SQLite transaction. All of it runs on the phone, in TypeScript.

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: `expo-file-system` (picker and reading), `fflate` (unzipping `.xlsx`), `libphonenumber-js`, React Hook Form with Zod (the edit sheet), TanStack Query 5

**Storage**: SQLite through `localStore.writeMany`. No table of its own, and the file isn't kept

**Testing**: Jest: pure functions, real `.xlsx` fixtures, and the whole screen on real SQLite

**Target Platform**: Android; Arabic (RTL) and English; light and dark

**Project Type**: Mobile app (`src/`, `tests/`)

**Performance Goals**: No target was recorded. Files over 5 MiB are refused because they would freeze the screen (code comment beside `MAX_FILE_BYTES`, `sheet-import.tsx`)

**Constraints**: No connection needed. TypeScript only, so a change can go out as a quick update. The export's headers and tab layout are read by name, so a change there must be checked here ([workbook contract](../016-sheet-export/contracts/workbook.md))

**Scale/Scope**: 1 screen, 17 feature files, 1 repository

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below. The result was the same._

| Principle               | Status                | Notes                                                                         |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | Only the #215 part had a spec first. This one records the rest                |
| II. Simplicity          | Met                   | The app's own small readers, and one package for the zip                      |
| III. Domain Correctness | Met                   | Amounts are whole piasters and sums `bigint`                                  |
| IV. Security            | Met                   | The file is read on the phone, and an error report carries no record contents |
| V. Design System        | Met                   | Shared components; the edit sheet is the transaction form itself              |
| VI. Arabic/RTL          | Met                   | Every text is in both languages                                               |
| VII. Tests              | Met                   | The flows and rules are tested, and so is each fixed finding that can be run  |
| VIII. Boundaries        | Met, with a deviation | The service takes types, but no code, from the feature folder                 |
| IX. Scope               | Met                   | No server                                                                     |
| X. Agent Safety         | Met for this document | Documentation only                                                            |

## Project Structure

### Documentation (this feature)

```text
specs/015-sheet-import/
├── spec.md
├── plan.md                  # this file
├── research.md              # the choices and their sources
├── data-model.md            # what passes between the steps
├── quickstart.md            # how to check it
├── checklists/import.md     # for the reviewer
└── tasks.md
```

No `contracts/`: the only fixed layout it reads is Nuqta's own file, described in spec 016.

### Source Code (repository root)

```text
src/app/(app)/sheet-import.tsx        # the screen: steps, state, errors
src/features/sheetImport/
├── csv.ts, xlsxSniff.ts, xlsxReader.ts   # the file to rows of text
├── workbookTables.ts                 # a workbook to tabs, people and occasions
├── tabs.ts                           # spec 019: kinds of tab, one review from several
├── plan.ts                           # headers, columns, amounts, dates, rows, groups, totals
├── occasions.ts                      # the file's occasions against the notebook's
├── ColumnsStep.tsx, ReviewStep.tsx, SummaryStep.tsx
├── ChooseTabsSheet.tsx, ChooseOccasionsSheet.tsx, OccasionChoiceSheet.tsx
├── EditItemSheet.tsx, TickMark.tsx
├── AddOrImportSheet.tsx              # the entry from empty lists
└── useSheetImport.ts                 # the reads and the save
src/services/sheetImport/sheetImportRepository.ts, recordedKey.ts, personDetails.ts
src/i18n/locales/{ar,en}/settings.json    # sheetImport.*

tests/unit/sheetImport/, tests/unit/sheetExport/
tests/integration/settings/sheet-import-screen.test.tsx
tests/fixtures/sheetImport/, tests/fixtures/sheetExport/
```

**Structure Decision**: The existing layers: screen, feature hook, repository, local store.

## How it runs

1. **Pick**: the size is checked, then the first bytes say `.xlsx` or text. The Excel reader loads only when needed. The result is a list of tabs.
2. **Columns**: the ticked tabs are grouped by their headers, and each group gets one list of columns.
3. **Rows**: `reviewTabs` builds them once. They are rebuilt only when the ticked tabs, a column's meaning or its order change, and an edit changes only its own row. Until they are added, leaving or picking another file asks before edited rows are lost.
4. **Occasions**: when the file has any, a sheet over the columns step asks which to bring. Rows of an unticked one leave the review.
5. **Review**: each row's group and tick are worked out from the notebook, so a new choice or an edit moves it at once. "Add" under a filter only clears the filter.
6. **Add**: `planChanges` makes the writes, `writeMany` saves them in one transaction, and every list is read again. The result keeps the rows as they were at the tap.

A failed save is `storage_full` or `failed`. Only `failed` is reported, as `sheet-import`. What the user sees is in the spec's [Errors](spec.md#errors).

## Complexity Tracking

| Deviation                                         | Why it exists                                       | Simpler alternative                  |
| ------------------------------------------------- | --------------------------------------------------- | ------------------------------------ |
| Principle I: most of it built without a spec      | No reason found. It was built through pull requests | None now; this spec records it       |
| Principle VIII: service takes the feature's types | No reason found. They disappear when it is built    | Move the shared types to `src/types` |
