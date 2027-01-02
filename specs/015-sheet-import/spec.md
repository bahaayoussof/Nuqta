# Feature Specification: Import from a sheet (CSV and Excel)

**Feature Branch**: `feature/015-sheet-import` (this document only; the code is already written)

**Created**: 2027-01-02

**Status**: Retroactive. The owner's answers of 2027-01-02 are recorded under [Clarifications](#clarifications)

**Input**: User description: "Write the retroactive spec for importing from a sheet, as it will ship with PR #212 and PR #215."

> **Retroactive spec.** It describes what `feature/019-import-tabs` does at commit `e02cbaf`: the import on `master` (app version 1.2.0) with PR #212, PR #215 and the fixes of this spec's findings on top. Both pull requests are still open, so phones don't have this yet. Choosing tabs and people with no amount are specified in [spec 019](../019-import-tabs/spec.md), which this document links to and doesn't repeat. Reasons are given only where a commit, a pull request or a code comment states them. Bugs and gaps are under [Findings](#findings), each with its state. The owner's decisions are under [Clarifications](#clarifications), and the requirements include them.

## Context

Many people already keep their gift money in a sheet. The import brings that list into the notebook: the user picks a file, chooses its tabs when there are several, says what each column means, checks the rows, and only then saves. It also reads back the Excel file that Nuqta itself exports ([spec 016](../016-sheet-export/spec.md)).

**In scope**: picking a CSV or `.xlsx` file, its columns, the review and its edit sheet, recognising people and transactions already in the notebook, bringing people and occasions from Nuqta's own file, the result, and the errors.

**Out of scope**: reading phone, relationship or occasion columns from a sheet that isn't Nuqta's own file; which tabs are listed and ticked, and the "No amount" group (spec 019); writing the exported file (spec 016); restoring a backup (spec 013); phone contacts.

### Pull requests covered

| PR                     | Merged              | What it brought to this feature                                                                                    |
| ---------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| #38, #42               | 2026-12-17          | The CSV import: file, columns, review, edit, result                                                                |
| #95, #104              | 2026-12-24          | Unreadable dates are flagged, other currencies refused, headers found under a title, clear messages for a bad file |
| #105                   | 2026-12-24          | Adding to people who already exist; the result as a table                                                          |
| #112                   | 2026-12-25          | The edit sheet is the transaction form; review in groups; recorded transactions start unticked                     |
| #89                    | 2026-12-26          | Reading `.xlsx`, with the details of people in Nuqta's own file                                                    |
| #134, #136, #152       | 2026-12-26 to 28    | The import offered from empty lists and from Home                                                                  |
| #143, #144             | 2026-12-26          | The app does not restart while the file picker is open                                                             |
| #149                   | 2026-12-28          | Occasions read back from Nuqta's own file                                                                          |
| #158, #175, #200, #201 | 2026-12-28 to 01-01 | A limit on unpacking, the filter as a sheet, no occasion type                                                      |
| #212                   | Open                | Grand totals, sheets with no header row, phones between countries, corrected names, and a failed save is reported  |
| #215                   | Open                | Every tab, people with no amount, a button that says only "Add" (spec 019), and the fixes of the findings below    |

### Reasons found in the history

- **Nothing is saved before "Add".** Part of the owner's original four-step design (#38).
- **Recorded transactions start unticked.** Importing the same file twice with "add to them" added everything twice (#112).
- **A row with no date is compared without one.** It takes the day of the import, so the same file on another day was added again with no warning (`f481ef9`).
- **A date that can't be read waits for an edit.** It used to become today without saying so (#95).
- **Each row shows its date with the month's name.** A day and month read the wrong way round could be saved unnoticed (#104).
- **Other currencies are refused.** `$100` was read as 100 pounds (#104).
- **A label is a total only when all its words are.** "مجموع الشلة" can be a shared gift, so the user judges it (#212).
- **A name shared by several people is left out.** Nobody can tell whose the transaction is (`65bf9d1`).
- **The user picks between occasions with the same name and date.** Pairing them by order could put rows in the wrong one (`442f6fc`).
- **A limit on unpacking.** A small crafted `.xlsx` could take more memory than the phone has (#158).
- **No words above "Add".** The line and the button said the same thing (spec 019).

## Clarifications

### Session 2027-01-02

- Q: Which version does this spec describe? → A: The branch `feature/019-import-tabs`, as it will ship, not `master`.
- Q: Should the import read every tab, and what about people with no amount? → A: Answered in [spec 019](../019-import-tabs/spec.md#clarifications). They were open questions 1 and 2 of this spec's first draft.
- Q: Which findings get fixed, and when? → A: All 17, before PR #212 and PR #215 merge, on `feature/019-import-tabs`. (This replaces the first answer, which left 6 to 17 for later.) A fix that needs a new sentence is built once the owner approves the sentence.
- Q: Should "Add" under a type filter add the hidden rows too? → A: No. When a filter is on, "Add" only clears the filter, so that every ticked row is visible. The next press adds. (Finding 3.)
- Q: Is a bare `£` Egyptian? → A: No. A lone `£` is refused like `$`. `E£` is still the Egyptian pound.
- Q: What should editing an unticked row do? → A: A row the user unticked stays unticked after an edit. (Finding 4.)
- Q: Is the month's name enough for sheets that write the month first? → A: Yes. No change.
- Q: Should an ordinary sheet's phone, relationship and occasion columns be read? → A: No. They are read only from Nuqta's own file.
- Q: How does the import ask before edited rows are lost? → A: With the app's existing discard sheet, in its existing words. (Finding 11.)
- Q: What do the fixes that need a new sentence say? → A: The sentences under [Approved sentences](#approved-sentences), as they were proposed. (Findings 13, 14, 15 and 17.)
- Q: What about years that don't follow each other, edits lost when the tabs or columns change, and the discard sheet's words about closing? → A: They stay as they are.

### Approved sentences

Approved by the owner on 2027-01-02, in both languages.

| Finding | Where it shows                                    | Arabic                                                  | English                                                                         |
| ------- | ------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| 13      | Under the occasion's name, in the occasions sheet | التاريخ متقراش، هتتضاف من غير تاريخ                     | The date couldn't be read, so it's added without one                            |
| 14      | On the person's row, in the review                | الموبايل مش رقم صحيح، هيتضاف من غيره                    | The phone isn't valid, so they're added without it                              |
| 14      | On the person's row, in the review                | القرابة أطول من 50 حرف، هيتضاف من غيرها                 | Relationship longer than 50 characters, so they're added without it             |
| 14      | On the person's row, in the review                | ملاحظات الشخص أطول من 500 حرف، هيتضاف من غيرها          | Their notes are longer than 500 characters, so they're added without them       |
| 14      | Under the occasion's name, in the occasions sheet | ملاحظات المناسبة أطول من 500 حرف، هتتضاف من غيرها       | The occasion's notes are longer than 500 characters, so it's added without them |
| 15      | The result's status, in place of "Failed"         | محتاج تعديل                                             | Needs fixing                                                                    |
| 15      | The result's count, in place of "failed"          | {{n}} محتاجين تعديل                                     | {{n}} need fixing                                                               |
| 17      | When the notebook can't be read                   | مقدرناش نقرا اللي متسجل عندك، فمش هنقدر نضيف. جرّب تاني. | We couldn't read your records, so nothing can be added yet. Try again.          |

The work that follows is in [tasks.md](tasks.md).

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Bring an existing list into the notebook (Priority: P1)

A user picks the sheet they keep, confirms what each column means, and adds all the rows at once.

**Why this priority**: This is the reason the feature exists.

**Independent Test**: On an empty notebook, import a CSV with name, paid, received and notes columns. The people, transactions and totals match the sheet.

**Acceptance Scenarios**:

1. **Given** a CSV with the usual headers, **When** the user picks it, **Then** its name and number of rows show, and its columns arrive matched.
2. **Given** headers the app doesn't know, **When** the user reaches the columns, **Then** they give each column a meaning, and can go on once there is a name column and a paid or received column.
3. **Given** a row with both a paid and a received amount, **When** the review opens, **Then** it gives two rows.
4. **Given** three rows for the same new name, **When** the user taps "Add", **Then** one person is made with three transactions.
5. **Given** a sheet with no header row, **When** it is picked, **Then** its first row is kept as data, and every column waits for a meaning.

---

### User Story 2 - Check and fix rows before saving (Priority: P1)

The user sees every row that will be added, leaves out what they don't want, and fixes what the app couldn't read.

**Why this priority**: Hand-made sheets have mistakes, and a wrong amount saved quietly is worse than one not imported.

**Independent Test**: Import a sheet with a missing name, a negative amount, a word in place of an amount and an impossible date. Each is flagged and stays out until it is edited.

**Acceptance Scenarios**:

1. **Given** rows that can't be accepted, **When** the review opens, **Then** they come first under "Need fixing", each with its reason, and can't be ticked.
2. **Given** a flagged row, **When** the user corrects it in the edit sheet, **Then** it moves to the right group, ticked.
3. **Given** a total row, **When** the review opens, **Then** it isn't there. One line above "Add" says so only when it differs from the rows to add and the ones already recorded, together.
4. **Given** edited rows, **When** the user goes back and returns with the same tabs and columns, **Then** the edits are still there.
5. **Given** a flagged date, **When** the user opens the row and saves it without picking a date, **Then** the date field was empty and the row is still flagged.
6. **Given** a row the user unticked, **When** they edit it, **Then** it stays unticked.
7. **Given** a type filter, **When** the user taps "Add", **Then** only the filter is cleared. The next tap adds.
8. **Given** edited rows, **When** the user goes back from the first step or asks for another file, **Then** the app's discard sheet asks first.

---

### User Story 3 - Import into a notebook that already has records (Priority: P1)

The sheet overlaps with the notebook, and nothing is doubled.

**Why this priority**: Doubled records make balances wrong, and no single step undoes an import.

**Independent Test**: Import the same dated sheet twice. The second time, every transaction starts unticked.

**Acceptance Scenarios**:

1. **Given** a name that one person in the notebook has, **When** the review opens, **Then** its rows are under "Already in Nuqta" and will go to that person.
2. **Given** the user picks "New person" on that group's heading, **When** they add, **Then** a new person is made for each of those names, and the old ones are unchanged.
3. **Given** a name that several people share and the choice "Add to them", **When** the review opens, **Then** its rows say so and can't be ticked.
4. **Given** a transaction already recorded for that person with the same direction, amount and date, **When** the review opens, **Then** its row says so and starts unticked. The user may tick it.
5. **Given** a row with no date, **When** that person has the same direction and amount on any date, **Then** it starts unticked and says that only the amount matches.

---

### User Story 4 - Read back Nuqta's own Excel file (Priority: P2)

The user exports the notebook and later imports that file, on the same phone or another.

**Why this priority**: It can carry a notebook to another phone, but the Drive backup is the main way.

**Independent Test**: Export a notebook, import it on an empty one, and compare people, transactions and occasions.

**Acceptance Scenarios**:

1. **Given** a file exported in either language, also after LibreOffice saved it again, **When** it is picked, **Then** its columns are matched.
2. **Given** people who are new to the notebook, **When** they are added, **Then** they get their relationship, phone and notes from the file. A phone number survives between phones set to different countries.
3. **Given** a name corrected on the file's Transactions tab, **When** it is imported, **Then** there is one person, under the new name, with their details. The same holds for a name corrected in the review.
4. **Given** the file has occasions, **When** the user leaves the columns, **Then** a sheet lists them, and the transactions with no occasion as one more choice, all ticked. A ticked one that will be made without its date or its notes says so.
5. **Given** an occasion the notebook has with the same name and date, **When** the user goes on, **Then** its transactions go into it, unless the user chose another one or a new one, whose name they can change.
6. **Given** a row whose occasion can't be told, **When** the review shows it, **Then** it warns that it will be added with no occasion.
7. **Given** a new person whose phone isn't valid, or whose relationship or notes are too long, **When** the review opens, **Then** their first ticked row says which detail they are added without.

---

### User Story 5 - See what happened (Priority: P2)

After "Add", the user sees each row as added, skipped or needing a fix.

**Why this priority**: Records are saved by then; this only confirms them.

**Independent Test**: Add a sheet with one unticked and one flagged row. The three counts match the rows.

**Acceptance Scenarios**:

1. **Given** the import was saved, **When** the result opens, **Then** it has a card for each count and a table of every row with its name, amount and status.
2. **Given** a count above zero, **When** the user taps its card, **Then** only its rows show. Tapping it again shows all.
3. **Given** occasions were made or added into, **When** the result opens, **Then** a line for each says so.
4. **Given** the result, **When** the user taps "Import another file", **Then** the import starts again. "Done" and Back return to where they came from.

---

### User Story 6 - Understand a file that can't be read (Priority: P2)

The user picks a wrong file and is told what to do.

**Why this priority**: The file comes from outside the app, so this is normal.

**Independent Test**: Pick each kind of bad file. Each gives its message, and another file can be picked.

**Acceptance Scenarios**:

1. **Given** a bad file, **When** it is picked, **Then** the message for its case shows (see [Errors](#errors)), and nothing else changes.
2. **Given** the save fails, **When** the message shows, **Then** it says nothing was saved, and the review is still there.

### Edge Cases

- **Two identical rows**, in one tab or in two ticked tabs, are both added. Only records already in the notebook count as repeats (#112).
- **A zero, a dash or a blank** is no amount, not an error.
- **Amounts** may have Arabic digits, separators and the Egyptian pound's words or `E£`. Another currency is flagged, a lone `£` included, and also when it is only the format of an Excel cell. More than two decimals, or more than 10,000,000, is flagged.
- **Dates** are day, month, year, or year first. Two-digit years and month names are flagged. In Excel, a real date cell is read however it is shown, in a workbook of the 1904 date system too. A number too large to be a date is flagged, and the rest of the file is read.
- **A name spelt two ways** that differ only in Arabic letter forms, case, spaces or punctuation is one person.
- **A label with a word that isn't a total's**, such as "مجموع الشلة" or "إجمالي أحمد", stays in the review, ticked.
- **The word "أسماء"** beside an amount is a woman's name, not a header.
- **Editing a row** judges it again, and the user's own tick stays. A row that only started unticked, because it is recorded, comes back ticked when the edit makes it a new transaction.
- **Changing the ticked tabs, or a column's meaning or order,** builds the rows again without their edits, and doesn't ask.
- **A type filter** changes only what is on screen. "Add" clears it first, so that every row that will be added has been on screen.
- **Some occasions left unticked**: their rows aren't in the review, the people with no transactions aren't added, and the total isn't compared.
- **"Add" with no row ticked** works when a picked occasion is new, and the file has it with no transactions, because the occasion itself is added. The review doesn't say so. An occasion whose transactions are all left out isn't made.
- **Nuqta's Transactions tab left unticked**, beside tabs the user added: the file's people with no transactions stay out too, and only the occasions of the ticked rows are offered.
- **A hand-made tab** with "إجمالي استلمت" or "Transactions" among its headers is an ordinary tab. Nuqta's People tab is the one with every header that the export writes.
- **Columns named after years** that follow each other, such as 2024 and 2025, are headers. A single year, or years with gaps, still read as amounts.
- **Nuqta's file saved as CSV** holds the transactions only, so occasions and people's details aren't read.

## Requirements _(mandatory)_

### Functional Requirements

**Starting and reading the file**

- **FR-001**: Users MUST be able to open the import from Settings, from Home's add sheet, and from the add button of an empty People, Transactions or Occasions list.
- **FR-002**: The app MUST read CSV text separated by commas, semicolons or tabs, and `.xlsx` workbooks, told apart by the content and not the name. Formulas MUST give their saved result.
- **FR-003**: It MUST refuse the files listed under [Errors](#errors).
- **FR-004**: It MUST NOT restart itself for an update while the phone's file picker is open.
- **FR-005**: The headers MUST come from the first of the top 10 filled rows that has a name header and another known one, then one with a name header alone, then the first row with more than one cell. When that last one holds an amount or a date, the sheet has no headers and every row is data, unless its numbers are years that follow each other.
- **FR-006**: In a workbook, the tabs MUST be listed, ticked and grouped as [spec 019](../019-import-tabs/spec.md#functional-requirements) says (FR-001 to FR-010). Nuqta's own People and Occasions tabs are never listed, and its people and occasions come only with its Transactions tab.

**What is left out**

- **FR-007**: Any total MUST be left out: a row whose name cell is a total's label, a column whose header is one (it starts as "Ignore"), and a summary tab (it starts unticked). A cover tab isn't listed.
- **FR-008**: The sheet's total row MUST be compared with the ticked rows and the ones already recorded, and one line MUST say when they differ. Subtotals MUST be added up, unless the last one is the whole sheet's. With several tabs it is compared only when each has a total row.

**Columns**

- **FR-009**: Name, paid, received, notes and date columns MUST be matched by their usual Arabic and English headers. Every other column MUST start as "Ignore".
- **FR-010**: Users MUST be able to give a column one of those meanings, ignore it, or keep it under a name they type. Each meaning belongs to one column of a list, and a typed name that another column uses MUST be refused.
- **FR-011**: A transaction's note MUST hold the notes column and every column kept under a typed name, in the columns' order. Users MUST be able to change the order by dragging, or with screen reader actions.

**Review**

- **FR-012**: The review MUST have up to four groups, in this order: "Need fixing", "Already in Nuqta", "New people" and "No amount". The first heading MUST count rows, the others people. An empty group MUST have no heading.
- **FR-013**: "Need fixing" MUST hold a row with no name, a name over 100 characters, an amount that is negative or can't be read, a date that can't be read, or a note over 500 characters. Of a person with no amount, the name and the note are checked, unless the notebook has them already.
- **FR-014**: People with a name and no amount MUST come in settled, ticked, in "No amount", and MUST be able to be unticked (spec 019, FR-012 to FR-017).
- **FR-015**: A blank date MUST take the day of the import.
- **FR-016**: Rows MUST go to the person who already has that name by default. Users MUST be able to choose new people instead, once for all of them. A name that several people share MUST NOT be added to.
- **FR-017**: A transaction already in the notebook MUST start unticked and say so, as User Story 3 describes.
- **FR-018**: Users MUST be able to show only the paid or only the received rows. A type with no rows MUST NOT be pickable. With a filter on, "Add" MUST only clear it, and a double tap MUST NOT also add.
- **FR-019**: The one button MUST say only «إضافة» ("Add"), with no count (spec 019, FR-018). It MUST be disabled while nothing would be added, while the notebook's people, transactions and occasions aren't read yet, and while it saves.

**The row's edit sheet**

- **FR-020**: The pen MUST open the transaction form on a sheet, with a typed name in place of a chosen person and no occasion: direction, amount, name, date and note.
- **FR-021**: It MUST NOT save without a name of up to 100 characters, a valid amount, and a note of up to 500. A person with no amount may stay without one.
- **FR-022**: Closing it MUST leave the row as it was. A date that couldn't be read MUST show as empty, and the row MUST stay flagged until one is picked.

**Nuqta's own file**

- **FR-023**: New people MUST get the relationship, phone and notes of the file's People tab, and its people with no transactions MUST join "No amount". A name corrected in the review MUST keep these details. A phone that isn't valid, a relationship over 50 characters and notes over 500 MUST be left out, and the review MUST say so once for each new person who is added, on their first ticked row.
- **FR-024**: Users MUST be able to choose which occasions to bring, and for one that the notebook has, where its transactions go. When several match, each MUST show its number of transactions, total and the day it was added. A new occasion MUST be made only when one of its transactions is added, or when the file has it with none. A new one MUST be made without a date that can't be read and without notes over 500 characters, and the sheet MUST say so under its name while it is ticked. One that is added into says nothing, because it doesn't change.

**Saving and the result**

- **FR-025**: Nothing MUST be written before "Add". Then everything MUST be saved or nothing, a double tap MUST save once, and Back MUST do nothing while it saves.
- **FR-033**: Leaving the import, or asking for another file, MUST ask first when a row was edited and not added.
- **FR-026**: Existing people, and the details of existing occasions, MUST NOT change.
- **FR-027**: The result MUST show what User Story 5 describes. A row that still had a problem MUST read "Needs fixing", not "Failed".
- **FR-028**: A save that fails for an unknown reason MUST be reported with no record contents. A full phone and an unreadable file MUST NOT be reported.
- **FR-029**: The import MUST work with no connection, and the file MUST be read on the phone only.

**Languages, direction and large fonts**

- **FR-030**: Every text MUST exist in Arabic and English, and the screens MUST mirror with the language. Amounts MUST read left to right in both, with Latin digits.
- **FR-031**: Headers and amounts MUST be recognised in both languages, whatever the app's language.
- **FR-032**: With a large font, amounts and statuses in the review and the result MUST shrink to fit, the heading's choice MUST move under its name, and buttons side by side MUST grow together. Names take one line in the review and two in the result, then end with "…". (Read in the code; not tried on a phone.)

### Errors

| When                                                    | What the user is told                                          |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| The file is over 5 MiB                                  | It is too big, and the limit                                   |
| The text isn't UTF-8 (an old `.xls` file ends here too) | The letters can't be read, and how to save the file again      |
| The file is empty                                       | The file is empty                                              |
| It has headers and no rows                              | There are no rows under the headers                            |
| It is damaged, or unpacks past 50 MiB                   | It couldn't be read; check that it is an Excel or CSV file     |
| A list of columns has no name, or no paid or received   | What is missing, and in which tab when there are several lists |
| The notebook can't be read                              | The records couldn't be read, with "Try again"                 |
| The save fails                                          | Nothing was saved, and whether the phone is full               |

### Key Entities

- **Sheet**: The picked file's tabs, headers and rows. It isn't kept after the import.
- **Column**: A header, the kind of values under it, and the meaning given to it.
- **Review row**: One amount from the sheet, or a person with none, with any problem and whether it will be added.
- **File's person** and **file's occasion**: Read only from Nuqta's own file.
- **Result**: What happened to each row, shown once.

## Success Criteria _(mandatory)_

These outcomes were written from the finished feature. No targets were recorded when it was built.

### Measurable Outcomes

- **SC-001**: A sheet with the usual headers goes from picked file to saved rows with no column changed by hand.
- **SC-002**: Importing the same file a second time adds no transaction and no person unless the user ticks something. It makes no empty occasion either.
- **SC-003**: After any failed or abandoned import, the notebook holds exactly what it held before.
- **SC-004**: Every row of a ticked tab with a name is in the review, or named by another row there, or is a total. The result accounts for every row of the review.
- **SC-005**: A notebook exported and imported on an empty phone has the same people, transactions, amounts, dates and occasions, when no two people share a name (spec 016, Finding 4).
- **SC-006**: No amount or date that the app couldn't read is saved unless the user gives one.

## Assumptions

- All amounts are in Egyptian pounds; the app has one currency.
- People write the day before the month. `05/06/2026` is 5 June, and the month's name in the review is enough to notice a sheet that means otherwise.
- Files come from Google Sheets, Excel, LibreOffice or Nuqta. Old `.xls` files aren't supported.
- Imported records are ordinary records. The next backup includes them, and they are removed one at a time.
- PR #212 and PR #215 merge with all 17 findings fixed. This spec describes them at `e02cbaf`.

## Findings

Findings 1, 2, 4 to 10, 12 to 14 and 16 were confirmed by running the import's own functions, and its edit sheet, on made-up data (for Finding 14, only the long note). The others were found by reading. All were confirmed again before the fixes: 1 to 12, 16, the lone `£`, and parts of 14 and 17 by tests that failed without the fix, and the rest by reading. None was tried on a phone, and neither pull request was. They are ordered by harm. The first draft's Findings 1 to 6 are fixed by #212 and #215.

Each finding describes the import at `0e0a9c3`, and its line numbers are of that commit. **Fixed** means fixed at `0d07f64`, or at `e02cbaf` for 13, 15, and the parts of 14 and 17 that needed a [sentence](#approved-sentences), with a test wherever there is something to run. None is open.

1. **A date that couldn't be read can be saved as today with no warning.** The edit sheet opens on today's date, as if the file said so, and saving it clears the problem even when the date wasn't touched (`src/features/sheetImport/EditItemSheet.tsx:118`). It is worse when the amount is unreadable too: only the amount is flagged (`src/features/sheetImport/plan.ts:361`), so the user never hears about the date. A person with no amount whose date can't be read has the same problem once given an amount. → **Fixed**: the date shows as empty, and the row stays flagged until one is picked.
2. **In Excel, an amount in another currency is read as pounds.** A cell that shows `$100.00` holds the number 100 and a format, and the reader drops the format (`src/features/sheetImport/xlsxReader.ts:161`). The row arrives ticked as 100 pounds. Only `$100` typed as text, or in a CSV, is refused. → **Fixed**: the cell's currency is read from its format, and another currency is flagged.
3. **"Add" under a filter also adds the rows the filter hides, and nothing says so.** The totals and counts that gave a hint are gone by design (`src/app/(app)/sheet-import.tsx:187`, `:585`). Only the result shows it, after saving. → **Fixed**: "Add" clears the filter first.
4. **Editing an unticked row ticks it again.** The code comment says this is meant (`EditItemSheet.tsx:122`), but the user isn't told. A row they left out and then opened gets added. → **Fixed**: the user's own tick stays.
5. **A hand-made tab with "إجمالي استلمت" or "Total received" is taken for Nuqta's People tab.** A name header and that one are enough (`src/features/sheetImport/workbookTables.ts:87`). Alone in the file, the message is "The file is empty". Beside other tabs it isn't listed, its amounts are ignored, and its people arrive ticked in "No amount". "عدد المعاملات" and "Transactions" do the same. → **Fixed**: the People tab needs every header that the export writes.
6. **Leaving out Nuqta's Transactions tab brings its people with no transactions.** In an exported file to which the user added a tab, unticking Transactions puts everyone in "No amount", ticked (`src/features/sheetImport/tabs.ts:240`). → **Fixed**: they come only with that tab, and so do the file's occasions.
7. **One odd cell refuses the whole file.** A very large number in a cell formatted as a date, such as a phone number, breaks the reader (`xlsxReader.ts:54`), and the message is that the file couldn't be read. → **Fixed**: the cell is flagged, and the rest is read.
8. **Headers that are only years become a row.** With a name header the app doesn't know, such as "الشخص", and columns called 2024 and 2025, the headers count as data (`plan.ts:135`). "الشخص" can then arrive as a new person with 2,024 pounds, ticked. → **Fixed** for years that follow each other. A single year, or years with gaps, can as well be amounts.
9. **Correcting a name in the review loses that person's details.** In Nuqta's own file, the phone, relationship and notes are looked up by the new name and not found (`src/services/sheetImport/sheetImportRepository.ts:117`). Correcting it in the file itself keeps them (#212). → **Fixed**: the details go to the new name, unless a row keeps the old one.
10. **Importing an old file again can make empty occasions.** If its transactions are already recorded, they start unticked, but the picked occasions are still made (`src/features/sheetImport/occasions.ts:174`). With no row ticked, "Add" is enabled for them, and since #215 the review doesn't say that they are coming. → **Fixed**: an occasion is made only for a transaction that is added, or when the file has it with none.
11. **Leaving the import doesn't ask about edited rows.** The other forms ask before unsaved text is lost (#105). Going back from the first step, or picking another file, drops every edit (`sheet-import.tsx:200`, `:275`). → **Fixed**, with the discard sheet of the other forms.
12. **"Differs from the sheet's total row" shows when nothing is wrong.** It compares only ticked rows (`plan.ts:624`), so it shows whenever repeats start unticked. In a tab with subtotals, only the last total is compared (`plan.ts:429`). → **Fixed**: recorded rows count, and subtotals are added up.
13. **An occasion's date that can't be read is dropped with no message**, and the occasion is made without one (`workbookTables.ts:94`). → **Fixed**: the occasions sheet says so.
14. **Other details are dropped with no message.** These are a phone that isn't valid, a relationship over 50 characters, notes over 500 for a person or an occasion, the long note of a person with no amount, and a person on the People tab whose name is over 100 (`sheetImportRepository.ts:18`, `:27`; `occasions.ts:178`; `tabs.ts:277`). → **Fixed**: the last two now wait under "Need fixing". The others are still left out, and the review or the occasions sheet says so.
15. **"Failed" is the wrong word for rows still waiting for an edit.** They were never tried (`plan.ts:589`). → **Fixed**: they read "Needs fixing".
16. **Dates from Excel for Mac's old 1904 setting come in about four years early** (`xlsxReader.ts:55`). → **Fixed**.
17. **Small things.**
    - When the notebook can't be read, the message always blames the people, though it may be the transactions or occasions (`sheet-import.tsx:569`). → **Fixed**: it says "your records".
    - A column with no header has no name for a screen reader, and its sheet has no title (`src/features/sheetImport/ColumnsStep.tsx:234`, `:269`). → **Fixed**, with the words that its row already showed.
    - The first step counts a total row as a row (`sheet-import.tsx:428`), while "Choose tabs" doesn't. → **Fixed.**
    - `README.md:10` mentions CSV only, as does the comment at `sheet-import.tsx:109`. → **Fixed.**
    - The import's service takes functions from the feature folder (`sheetImportRepository.ts:3`), the opposite of the usual direction. → **Fixed**: it takes only types.
