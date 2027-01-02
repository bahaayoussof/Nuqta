# Implementation Plan: Import every tab, and people with no amount

**Branch**: `feature/019-import-tabs` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/019-import-tabs/spec.md`

## Summary

`workbookTables` returns every tab worth listing in place of the first one. A new pure file, `tabs.ts`, says what each tab is (data, summary, unmatched), groups the ticked ones by their headers, and builds one review from all of them. The screen gains one bottom sheet, the columns step draws one list per group, and the review gains a last group for people with no amount. Saving doesn't change: those people go through the path that already adds people with no transactions.

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: none new

**Storage**: SQLite through `localStore.writeMany`, in one transaction. No schema change.

**Testing**: Jest. Pure functions, real `.xlsx` fixtures, and the whole screen on a real SQLite store.

**Target Platform**: Android; Arabic (RTL) and English; light and dark

**Project Type**: Mobile app (`src/`, `tests/`)

**Performance Goals**: a 5 MB file, the largest accepted, opens the tab sheet with no long freeze. Each tab is read once when the file is picked.

**Constraints**: no connection needed; JavaScript only, so that it can go out as a quick update on 1.2.0; no record contents or tab names in an error.

**Scale/Scope**: 3 new files, 7 changed files, 1 screen

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, before the code and again after the design below. The result was the same._

| Principle               | Status | Notes                                                                                           |
| ----------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Met    | The owner approved the drawings, then asked for the spec and the code in one go                 |
| II. Simplicity          | Met    | No new package. One existing list of people with no transactions is folded into the review      |
| III. Domain Correctness | Met    | No transaction of zero. Sums are `bigint` in piasters. Totals are never added                   |
| IV. Security            | Met    | Nothing leaves the phone. Nothing new is logged                                                 |
| V. Design System        | Met    | `BottomSheet`, `AppFlatList`, `GroupedRow`, `Icon`; the checkbox's look moves to one component  |
| VI. Arabic/RTL          | Met    | Every text in both languages, with `countForm`; `start`/`end` only                              |
| VII. Tests              | Met    | Tests first for the tabs, the totals, the review and the save; the flow is tested on the screen |
| VIII. Boundaries        | Met    | Rules in pure files, the screen wires them, the repository writes                               |
| IX. Scope               | Met    | No server, no new permission                                                                    |
| X. Agent Safety         | Met    | New branch and pull request on the owner's word. The merge waits for his                        |

## Project Structure

### Documentation (this feature)

```text
specs/019-import-tabs/
├── spec.md
├── plan.md                    # this file
├── research.md                # the choices and why
├── data-model.md              # what passes between the parts
├── quickstart.md              # how to check it
├── checklists/
│   ├── requirements.md
│   └── import.md              # for the reviewer
└── tasks.md
```

No `contracts/`: the feature has no interface outside the app. The files it reads are described in the spec.

### Source Code (repository root)

```text
src/features/sheetImport/
├── tabs.ts                    # NEW: what a tab is, groups by headers, one review, people to save
├── ChooseTabsSheet.tsx        # NEW: "Choose tabs"
├── TickMark.tsx               # NEW: the checkbox's look, used by the three lists that draw it
├── plan.ts                    # people with no amount, the review's last group, title lines
├── workbookTables.ts          # returns every tab to choose from
├── ColumnsStep.tsx            # one list per group of tabs
├── ReviewStep.tsx             # the new row; the footer without its words
├── EditItemSheet.tsx          # an amount is optional for a person with no amount
└── ChooseOccasionsSheet.tsx   # uses TickMark
src/app/(app)/sheet-import.tsx # wires the sheet, the groups and the button
src/i18n/locales/{ar,en}/settings.json

tests/unit/sheetImport/tabs.test.ts                    # NEW
tests/unit/sheetImport/{plan,handmadeFiles,importSheet,editItemSheet}.test.*
tests/integration/settings/sheet-import-screen.test.tsx
tests/fixtures/sheetImport/handmade-tabs.xlsx          # NEW
tests/fixtures/sheetImport/handmade-no-amount.xlsx     # NEW
```

**Structure Decision**: the existing layers. The rules are pure functions in `src/features/sheetImport/`, and the repository isn't changed.

## How it runs

1. **Pick**: `readXlsx` → `workbookTables` → the listed tabs, with each row's line made unique across the file. A CSV is one tab.
2. **Continue**: more than one listed tab opens the sheet. One goes straight on.
3. **Columns**: the ticked tabs are grouped by headers. A group that was there before keeps its columns.
4. **Review**: each tab gives its rows with its group's columns. They are joined in the file's order, repeated people with no amount are dropped, and Nuqta's own people with no transactions come last.
5. **Add**: the ticked transactions as today, and the ticked people through the existing `alone` list.

## Complexity Tracking

Nothing to justify.
