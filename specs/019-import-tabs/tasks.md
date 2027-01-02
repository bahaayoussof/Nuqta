---
description: 'Task list for 019 Import every tab, and people with no amount'
---

# Tasks: Import every tab, and people with no amount

**Input**: Design documents from `specs/019-import-tabs/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

**Tests**: Required (constitution, Principle VII). They are written first and must fail before the code.

## Format: `[ID] [P?] [Story] Description with file path`

- **[P]**: different files, and no dependency on an unfinished task.
- **[Story]**: US1 several tabs, US2 different headers, US3 people with no amount, US4 a clean review.

---

## Phase 1: Setup

- [x] T001 [P] Made-up files `handmade-tabs.xlsx` (cover, 2024, 2025 with other headers, summary) and `handmade-no-amount.xlsx` in `tests/fixtures/sheetImport/`

---

## Phase 2: Foundational

- [x] T002 `settled` rows, title lines and the `noAmount` group in `src/features/sheetImport/plan.ts` (FR-012 to FR-017), with tests in `tests/unit/sheetImport/plan.test.ts`
- [x] T003 [P] The checkbox's look in `src/features/sheetImport/TickMark.tsx`, used by `ChooseOccasionsSheet.tsx` and `ReviewStep.tsx`

---

## Phase 3: User Story 1 - Bring every year in the file (Priority: P1)

**Goal**: every tab with names and amounts can be brought, and no total is.

**Independent Test**: steps 1, 2, 4 and 9 of [quickstart.md](quickstart.md).

- [x] T004 [US1] Tests for listing, kinds, sums and one review from several tabs in `tests/unit/sheetImport/tabs.test.ts`
- [x] T005 [US1] `src/features/sheetImport/tabs.ts`: what a tab is (FR-001 to FR-003, FR-006, FR-007), and one review from several (FR-011)
- [x] T006 [US1] Return every tab, with lines unique in the file, from `src/features/sheetImport/workbookTables.ts`
- [x] T007 [US1] Texts in `src/i18n/locales/ar/settings.json` and `src/i18n/locales/en/settings.json`, and the template keys in `tests/unit/i18n/completeness.test.ts` (FR-020)
- [x] T008 [US1] "Choose tabs" in `src/features/sheetImport/ChooseTabsSheet.tsx` (FR-004, FR-005, FR-021)
- [x] T009 [US1] Open it from `src/app/(app)/sheet-import.tsx`, and keep ticks and edits when nothing changed (FR-010)

---

## Phase 4: User Story 2 - Tabs with different headers (Priority: P2)

**Goal**: each set of headers keeps its own meanings.

**Independent Test**: step 3 of [quickstart.md](quickstart.md).

- [x] T010 [US2] Tests for grouping by headers in `tests/unit/sheetImport/tabs.test.ts`
- [x] T011 [US2] Group the ticked tabs in `src/features/sheetImport/tabs.ts` (FR-008)
- [x] T012 [US2] One list per group in `src/features/sheetImport/ColumnsStep.tsx`, and the line that names the tab still missing a column in `src/app/(app)/sheet-import.tsx` (FR-009)

---

## Phase 5: User Story 3 - Keep people who have no amount (Priority: P2)

**Goal**: nobody in the file is dropped without a word.

**Independent Test**: steps 5 to 8 of [quickstart.md](quickstart.md).

- [x] T013 [US3] The row in `src/features/sheetImport/ReviewStep.tsx` (FR-013, FR-014)
- [x] T014 [US3] An optional amount in `src/features/sheetImport/EditItemSheet.tsx` (FR-016), with a test in `tests/unit/sheetImport/editItemSheet.test.tsx`
- [x] T015 [US3] Nuqta's own people with no transactions as rows, and the ticked people passed to the save, in `src/features/sheetImport/tabs.ts` and `src/app/(app)/sheet-import.tsx` (FR-012, FR-019)

---

## Phase 6: User Story 4 - A clean review (Priority: P3)

**Goal**: one button that says "Add".

**Independent Test**: step 4 of [quickstart.md](quickstart.md).

- [x] T016 [US4] Take the words out of `ReviewFooter` in `src/features/sheetImport/ReviewStep.tsx`, leave the warning about the sheet's total, and remove the texts nothing uses (FR-018)

---

## Phase 7: Checks

- [x] T017 The whole flow in `tests/integration/settings/sheet-import-screen.test.tsx`: tabs, headers, no amount, the button, going back
- [x] T018 Real files in `tests/unit/sheetImport/handmadeFiles.test.ts`
- [x] T019 `npm run typecheck`, `npm run lint`, `npm test`, and the native fingerprint against 1.2.0
- [ ] T020 [quickstart.md](quickstart.md) on a phone, by the phone tester

---

## Phase 8: Spec 015's findings

The review of the whole import found 17 problems. The owner asked for all of them to be fixed on this branch before the merge. The numbers are those of spec 015, on the branch `feature/015-sheet-import`.

- [x] T021 [P] Reading the file: currencies in `src/features/sheetImport/xlsxReader.ts`, odd date cells, the 1904 setting, years as headers in `plan.ts`, and Nuqta's People tab in `workbookTables.ts` (Findings 2, 5, 7, 8, 16)
- [x] T022 The review in `src/features/sheetImport/plan.ts`, `EditItemSheet.tsx` and `src/app/(app)/sheet-import.tsx`: an unread date, the user's own tick, the filter, the total row, and the discard sheet (FR-018, FR-025; Findings 1, 3, 4, 11, 12)
- [x] T023 Nuqta's own file in `src/features/sheetImport/tabs.ts`, `workbookTables.ts` and `occasions.ts`: people and occasions only with their tab, details that follow a corrected name, no empty occasions (FR-023; Findings 6, 9, 10)
- [x] T024 The approved sentences for what is left out and for "Needs fixing", in `src/i18n/locales/{ar,en}/settings.json`, `src/services/sheetImport/personDetails.ts`, `ReviewStep.tsx` and `ChooseOccasionsSheet.tsx` (FR-024; Findings 13, 14, 15, 17)
- [x] T025 Tests in `tests/unit/sheetImport/findings.test.ts`, `tests/unit/sheetImport/editItemSheet.test.tsx` and `tests/integration/settings/sheet-import-screen.test.tsx`

## Dependencies

- T002 comes before everything after Phase 2. T005 and T006 come before T008 to T012.
- US2 needs US1. US3 and US4 need only Phase 2, but they change the same screen as US1, so they follow it.
- T021 to T025 came after T019. T020 needs all of them and the pushed branch.
