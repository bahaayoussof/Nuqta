# Feature Specification: Import every tab, and people with no amount

**Feature Branch**: `feature/019-import-tabs`, on top of `fix/sheet-import-issues-nyochj` (PR #212)

**Created**: 2027-01-02

**Status**: Approved to write and build by the owner on 2027-01-02, from two drawings

**Input**: User description: "The sheet import reads only the first tab of an Excel file, so a cover tab hides the rest. Read every tab that has the table, let the user choose which ones to bring, and leave any total or summary out. A person with no amount goes into People as settled, ticked in the review so that the user can take them out."

## Context

"Import from a sheet" (Settings) takes an Excel file or a CSV through three steps: choose the file, match the columns, review the rows. Today it has two gaps:

- **Only the first tab is read.** In a file with one tab per year, the other years are dropped and nothing says so. When the first tab is a cover, the import shows the cover's text in place of the gifts.
- **A row with a name and no amount is dropped**, and nothing says so.

**In scope**: choosing tabs, matching the columns of tabs whose headers differ, people with no amount, and the words above the "Add" button in the review.

The review of the whole import (spec 015) found 17 problems, and their fixes are on this branch too. Spec 015 describes them. It is on the branch `feature/015-sheet-import` and not on `master` yet. This spec repeats only what changes its own rules.

**Out of scope**: the fixes in PR #212 (total rows, sheets with no headers, phone numbers, corrected names), the export (spec 016), telling apart two people with the same name, `.xls` files, and sheets with one column per occasion.

Terms used below:

- **Data tab**: a tab with a name column and a "paid" or "received" column, recognised by their headers, and at least one row with a name.
- **Summary tab**: a tab that repeats the totals of other tabs (FR-006).
- **Unmatched tab**: a tab that holds names and amounts, but whose headers don't say which column is which.
- **Person with no amount**: a row with a name where every amount is blank or zero.

## Clarifications

### Session 2027-01-02

The owner's answers. They were given in Egyptian Arabic.

- Q: Should the import ask which tab to read? → A: It should read every tab that has the table with the needed headers, like the first one. A cover in the first tab must not stop the rest.
- Q: What happens to a total or summary, whether it is a column, a row or a tab? → A: It is ignored and nothing is added from it.
- Q: What happens to a person with no amount? → A: They go into People as settled, so that an amount can be added later. The user can untick them during the import.
- Q: Should the cover tab be listed? → A: No. It would be ignored in any case, so it isn't shown.
- Q: Should the review say what will be added, above a button that says it again? → A: No. Take the words out and let the button say only "Add".
- Q: Does the last change need a new drawing? → A: No, build it.
- Told to the owner, with no objection: a heading inside the table, such as "The groom's family" in the name column, looks like a person with no amount. It shows ticked, and the user unticks it.
- Told to the owner, with no objection: a tab with amounts whose headers aren't known is listed without a tick, so that nothing goes missing unseen.

Recorded in spec 015 on the same day, and they change this feature:

- Q: Should "Add" under a type filter add the hidden rows too? → A: No. When a filter is on, "Add" only clears the filter. The next press adds.
- Q: How does the import ask before edited rows are lost? → A: With the app's existing discard sheet. Changing the tabs or the columns still drops the edits without asking.
- Q: What do the lines say about details that can't be kept? → A: The sentences approved in spec 015.

The drawings he approved are `import-tabs.png` and `import-no-amount.png`. They hold made-up names and are not in the repository. The words above the button in the second one are superseded by his later answer.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Bring every year in the file (Priority: P1)

A user keeps one tab per year, with a cover in front and a summary at the end. They pick the file and see the two years ticked, each with its totals. They continue, and both years reach the review.

**Why this priority**: Today most of such a file is lost without a word.

**Independent Test**: Import a file with a cover, two year tabs and a summary. The review holds the rows of both years and nothing else.

**Acceptance Scenarios**:

1. **Given** a file with more than one listed tab, **When** the user taps "Continue" on the first step, **Then** "Choose tabs" opens over it, with a card per tab: its name, what was paid and received in it, and its number of rows.
2. **Given** a cover, or any tab without both names and amounts that isn't called a summary, **When** the sheet opens, **Then** that tab isn't listed or counted.
3. **Given** one listed tab only, **When** the user continues, **Then** no sheet opens and that tab is read, even if a cover stands before it.
4. **Given** a summary tab, **When** the sheet opens, **Then** it is unticked, with "A summary, so we left it out". The user can tick it. "Select all" doesn't.
5. **Given** an unmatched tab, **When** the sheet opens, **Then** it is unticked and says that its headers aren't known.
6. **Given** two ticked tabs that both name the same new person, **When** the user adds them, **Then** one person is made, with the transactions of both tabs.
7. **Given** no tab is ticked, **When** the sheet is open, **Then** "Continue" can't be pressed.
8. **Given** the user goes back from the columns and continues again, **When** they change nothing, **Then** their ticks, column choices and edits are still there.

---

### User Story 2 - Tabs with different headers (Priority: P2)

One tab says "Paid" and the next says "Given". The user sees the columns of each under its tab's name, already matched.

**Why this priority**: People change their headers from year to year. Without this, one tab's columns would be read with the other's meanings.

**Independent Test**: Import two tabs with different headers. Each keeps its own columns, and the review has the right amounts.

**Acceptance Scenarios**:

1. **Given** ticked tabs with the same headers in the same order, **When** the columns step opens, **Then** there is one list of columns, as today.
2. **Given** ticked tabs with different headers, **When** it opens, **Then** each set of headers has its own list under the names of its tabs.
3. **Given** one list still lacks a name column or an amount column, **When** the user looks at the button, **Then** it is disabled and the line above it names that tab.
4. **Given** a file where no tab's headers are known, **When** the user picks a tab, **Then** they match its columns by hand, as they do today for one tab.

---

### User Story 3 - Keep people who have no amount (Priority: P2)

A row has a name and no amount. The person appears in the review's last group, ticked, as settled. After "Add" they are in People with no transactions.

**Why this priority**: The names matter to the user: they will record an amount later.

**Independent Test**: Import a file with two people who have amounts and two who don't. All four are in People, and two of them are settled.

**Acceptance Scenarios**:

1. **Given** a row with a name and blank or zero amounts, **When** the review opens, **Then** the row is in "No amount", ticked, with "New person with no transactions", and "Settled" in place of the amount.
2. **Given** the user unticks it, **When** they add the rest, **Then** that person isn't made, and the result counts them as skipped.
3. **Given** the name is already in the notebook, **When** the review opens, **Then** the row is faded, can't be ticked, and says "Already in Nuqta, nothing to add".
4. **Given** the user taps the pen and enters an amount, **When** they save, **Then** the row becomes a transaction like any other. If they change only the name, it stays a person with no amount.
5. **Given** the same name has an amount in another row of the ticked tabs, or has no amount twice, **When** the review opens, **Then** the person appears once.
6. **Given** Nuqta's own exported file, **When** it has people with no transactions, **Then** they appear in the same group, with the phone, relationship and notes the file holds.
7. **Given** a title above a table with no headers, **When** the review opens, **Then** the title isn't ticked.

---

### User Story 4 - A clean review (Priority: P3)

The bottom of the review is one button, "Add".

**Why this priority**: The line above the button and the button said the same thing.

**Independent Test**: Open the review with ticked rows. Nothing stands above "Add", and the button has no count.

**Acceptance Scenarios**:

1. **Given** ticked rows, **When** the review is open, **Then** the button says "Add" with no number, and there are no totals or counts above it.
2. **Given** nothing is ticked, **When** the review is open, **Then** the button is disabled.
3. **Given** the sheet's own total row differs from the ticked rows and the ones already recorded, **When** the review is open, **Then** one line says so. Nothing shows when they agree.
4. **Given** the review shows only the paid rows, **When** the user taps "Add", **Then** all the rows show and nothing is saved. The next press adds.

### Edge Cases

- **A tab with headers and no rows** (next year's empty tab): not listed.
- **A tab of names with no amount column**: not listed. When it is the only tab, it goes to the columns step as today.
- **A tab called a summary whose rows are years, with no names**: listed as a summary, as long as it has amounts.
- **A tab whose only amounts are in a total column** ("Name", "Total"): a summary.
- **Every listed tab is a summary or unmatched**: all are unticked, and the user picks.
- **No tab can be listed**: the first tab is read as today, so the user still sees what the file holds.
- **Two tabs with equal totals**: one is a summary only when it has fewer rows and every name in it is in the other. Two identical copies both stay ticked, with the same figures on both cards.
- **Hidden tabs** in Excel are listed like the others.
- **A total row in some of the ticked tabs only**: no comparison with the sheet's total, since nothing adds up to it.
- **Nuqta's own file**: its People and Occasions tabs are never listed. With no other tab added to it, no sheet opens.
- **Only some occasions of Nuqta's own file are picked**: its people with no transactions aren't brought, as today.
- **Nuqta's own file with a new, picked occasion that the file has with no transactions**: "Add" stays enabled with no row ticked, because the occasion itself will be added. An occasion whose transactions are all left out isn't made.
- **Nuqta's own Transactions tab left unticked**, beside tabs the user added: its people with no transactions aren't brought, and only the occasions of the ticked rows are offered.
- **A person with no amount whose row has a note**: the note goes into the person's notes. One over 500 characters, or a name over 100, waits under "Need fixing", unless the person is in the notebook already.
- **Several total rows in one tab**: the subtotals are added up, unless the last one is already the whole tab's.
- **Another currency, a negative or an unreadable amount**: still "Need fixing". It isn't "no amount".

## Requirements _(mandatory)_

### Functional Requirements

**Which tabs**

- **FR-001**: The import MUST look at every tab of an Excel file. A tab's place in the file MUST NOT decide whether it is read.
- **FR-002**: It MUST list data tabs, summary tabs and unmatched tabs, in the file's order, and MUST NOT list any other tab.
- **FR-003**: Data tabs MUST start ticked. Summary and unmatched tabs MUST start unticked and say why.
- **FR-004**: "Choose tabs" MUST open only when more than one tab is listed, and MUST say how many are.
- **FR-005**: "Select all" MUST tick every tab but the summaries. When all of those are ticked, it MUST become "Clear all".
- **FR-006**: A tab MUST count as a summary when its name says so ("ملخص", "Summary", "الإجمالي 2025"), when its only amounts are in total columns, or when what it paid and received equals the sum of the other data tabs.
- **FR-007**: A column whose header is a total MUST NOT count as an amount when the tabs are looked at, and MUST start as "Ignore". A total row MUST NOT be counted or added, in any tab.

**Columns**

- **FR-008**: Ticked tabs with the same headers in the same order MUST share one list of columns. Others MUST have their own, under their tabs' names. With one list, no tab name shows.
- **FR-009**: The step MUST go on only when every list has a name column and a "paid" or "received" column.
- **FR-010**: Going back and continuing with the same ticks and columns MUST keep the review's edits. Changing the ticks MUST keep the column choices of the tabs that stay.

**Review and saving**

- **FR-011**: The rows of all ticked tabs MUST be reviewed together and saved in one transaction: all or none.
- **FR-012**: A person with no amount MUST be saved as a person with no transaction. A transaction of zero MUST NOT be made.
- **FR-013**: They MUST form the last group, "No amount", and MUST show under the "All" filter only.
- **FR-014**: They MUST start ticked. A name already in the notebook MUST NOT be tickable, and that person MUST NOT be changed.
- **FR-015**: A person MUST appear once in the group, and not at all when another row of the file gives them an amount.
- **FR-016**: The pen MUST let the user give them an amount, and MUST let them change the name without one.
- **FR-017**: Lines above the table in a sheet with no headers MUST start unticked when they would come in as people.
- **FR-018**: The button MUST say only "Add". The totals, the counts, the new occasions and the "matches the total" line MUST go. The warning that the sheet's total row differs MUST stay, and MUST count rows already in the notebook as part of the sheet's total. With a type filter on, "Add" MUST only clear the filter.
- **FR-019**: The result MUST count people with no amount as added or skipped, like the other rows.
- **FR-023**: The people and occasions of Nuqta's own file MUST come only with its Transactions tab.
- **FR-024**: A new person's phone, relationship or notes that the app can't keep MUST be left out, and the person's row MUST say so. The same goes for a new occasion's date or notes, under its name.
- **FR-025**: Leaving the import, or picking another file, MUST ask first when a row was edited and not added.

**Everywhere**

- **FR-020**: Every new text MUST exist in Arabic and English, with Arabic's forms for one, two, few and many.
- **FR-021**: A tab's card MUST read as one checkbox to a screen reader, with its name, its amounts or the reason it is unticked, and its rows.
- **FR-022**: Nothing MUST be written before "Add". Names of tabs and files, and the contents of rows, MUST NOT reach an error report.

### Key Entities

- **Tab**: its name, its rows, its columns with their meanings, what was paid and received in it, and its kind (data, summary or unmatched).
- **Column list**: one set of headers, the tabs that have it, and a meaning for each column.
- **Review row**: a transaction, or a person with no amount. The second has a name and a note.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: In a file with a cover, two year tabs and a summary, every gift of both years reaches the review with no tap besides "Continue", and no total does.
- **SC-002**: Every person in the ticked tabs is either in the review or named by another row there. None is dropped without a trace.
- **SC-003**: A file that imports today with one tab imports with the same taps and the same transactions.
- **SC-004**: The sum shown on a tab's card equals the sum of its rows in the review.

## Assumptions

- The user keeps one row per gift or per person, as today.
- Headers are recognised by the same list as today. New header words aren't part of this work.
- The change is TypeScript only, so it can reach 1.2.0 as a quick update.
- PR #212 is merged first, or together with this one.
