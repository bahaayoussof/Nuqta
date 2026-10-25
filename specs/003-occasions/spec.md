# Feature Specification: Occasions

**Feature Branch**: `003-occasions`

**Created**: 2026-10-22

**Status**: Approved 2026-10-22 — product decisions Q1–Q3 and the type-unselected rule clarified
(see §Clarifications); plan decisions B1/B2 approved the same day (`plan.md` §Review decisions)

**Input**: User description: "003 Occasions — let the signed-in user record, browse, search, view,
edit, and remove social occasions (title, type, optional date, optional notes), owner-only,
Arabic/RTL-first, per specs/product.md, specs/domain-model.md, specs/data-model.md (occasions),
ADR-011/015, DESIGN.md §19/§20/§21/§24/§33/§34 and Stitch exports occasions_list +
add_edit_occasion_unified_inputs. No Transactions functionality."

**Sources**: `specs/README.md` (Planned Feature Order #3, Feature Dependencies),
`specs/product.md` (typical occasions; journey "add occasion"), `specs/domain-model.md`
(Occasion entity; optional Transaction–Occasion link), `specs/data-model.md` (`occasions`),
`specs/decisions.md` (ADR-011 optional link, ADR-015 no "closed" state, ADR-016 account
deletion), `specs/security.md`, `specs/localization.md`, `specs/design-system.md`,
`files/design/DESIGN.md` §10 (input family, grouped form surface), §15 TransactionRow (occasion
as metadata), §19 BottomNavigation, §20 SearchInput, §21 EmptyState, §23 Dialog, §24 Toast,
§33 Occasions List, §34 Add/Edit Occasion, §43 Shared States. Visual references (Stitch exports):
`files/design/exports/occasions_list/`, `files/design/exports/add_edit_occasion_unified_inputs/`.

**Depends on**: `001-authentication` (signed-in user, profile) and the shared design system and
navigation shell delivered with `002-persons` (both merged into `master`). Does **not** depend on
Transactions; Transactions (#4) will depend on this feature for its optional occasion selector.

## Clarifications

### Session 2026-10-22

- Q1: What does removing an occasion do? → A: Archive. The occasion is kept, hidden from the
  Occasions List, search, and every active occasion-selection flow, and stays resolvable by any
  transaction that references it. Nothing is physically deleted (except through account deletion,
  ADR-016).
- Q2: Which occasion types? → A: A fixed list of exactly six: Wedding (`زفاف / فرح`), Engagement
  (`خطوبة`), Marriage contract (`كتب كتاب / عقد قران`), Newborn celebration (`سبوع / عقيقة`),
  Birthday (`عيد ميلاد`), Other (`أخرى`). No custom type text field.
- Q3: What opens when an occasion row is tapped? → A: A new Occasion Details screen built from the
  shared design system and the established Person Details patterns, showing the approved occasion
  information and its actions (edit, delete). No mock transactions, no unrelated features.
- Additional: the type starts unselected and must be chosen explicitly by the user; no silent
  preselection (overrides the earlier "type preselected" default and the export's sample value).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add an occasion (Priority: P1)

A signed-in user records a social occasion (for example a relative's wedding) with a title, a
type, and optionally a date and notes, so that later money exchanges can be grouped under it.

**Why this priority**: "Add occasion" is an approved primary journey (`specs/product.md`), and the
Transactions feature's optional occasion selector needs occasions to exist.

**Independent Test**: Sign in, open the Add Occasion form, enter a title, choose a type, save; the occasion appears in the Occasions List and is still there after the app is restarted.

**Acceptance Scenarios**:

1. **Given** a signed-in user on the Add Occasion form, **When** they enter a valid title, choose a
   type, and save, **Then** the occasion is stored under their account, the shared success
   feedback appears ("تم حفظ المناسبة" in Arabic), and the user returns to the Occasions List with
   the new occasion visible.
2. **Given** the Add Occasion form, **When** the user saves with an empty or whitespace-only
   title, **Then** the save is blocked and a concise localized error is shown in the title field;
   nothing is created.
2a. **Given** the Add Occasion form just opened, **Then** no type is selected (the type field shows
   its placeholder); **When** the user saves without choosing a type, **Then** the save is blocked
   and a concise localized error is shown in the type field; nothing is created.
3. **Given** the Add Occasion form, **When** the user also picks a date and enters notes and
   saves, **Then** both are stored; **When** either is left empty, **Then** the occasion is stored
   without it.
4. **Given** an occasion titled "فرح إسلام" already exists, **When** the user adds another with
   the same title, **Then** a separate occasion is created; no duplicate warning or merge.
5. **Given** the form with data entered, **When** saving fails (no connection or server error),
   **Then** the entered data is kept, a localized error is shown, and the user can retry.
6. **Given** the form, **When** the user closes it without saving, **Then** nothing is created.

---

### User Story 2 - Browse and search occasions (Priority: P1)

A signed-in user opens the Occasions tab to see the occasions they recorded, newest first, and
finds one quickly by title.

**Why this priority**: The Occasions List is a root/tab screen (DESIGN.md §19, §33) and the entry
point to every other Occasions action. Shipping it takes the Occasions tab out of the
"coming soon" state.

**Independent Test**: With several occasions saved, open the Occasions tab, see them all newest
first, type part of a title in search, see only matches; clear search and see all again.

**Acceptance Scenarios**:

1. **Given** a signed-in user with saved occasions, **When** they open the Occasions tab, **Then**
   they see (per the `occasions_list` export): a root header with the title `سجل المناسبات` and
   the `أضف مناسبة` add action; the shared search field (placeholder `بحث في المناسبات...`); a
   section header with the total (`إجمالي المناسبات (n)`) and the sort note `مرتبة حسب الأحدث`;
   their occasions as rows on one grouped surface (type icon, title, `type • date` caption,
   linked-transaction count badge, chevron); the footnote `توثيق النقطة والواجب لكل مناسبة
   اجتماعية`; and the canonical BottomNavigation with "المناسبات" selected.
2. **Given** occasions with and without dates, **Then** dated occasions are listed newest date
   first, followed by undated occasions (newest created first).
3. **Given** an occasion with no linked transactions (always the case until the Transactions
   feature exists), **When** its row is shown, **Then** the count badge shows the zero state
   derived from real data — never a sample number.
4. **Given** a user with no occasions, **When** they open the tab, **Then** the shared EmptyState
   ("no occasions") appears with a way to add the first occasion.
5. **Given** the list, **When** the user types part of a title, **Then** only occasions whose title
   contains that text are shown; with no matches, the shared "search no results" state appears
   with a way to clear the search.
6. **Given** two users on different accounts, **Then** each sees only their own occasions.
7. **Given** the list is loading or fails to load, **Then** a non-blocking loading state is shown,
   and on failure a localized error with manual retry.
8. **Given** the Occasions feature is shipped, **When** the user taps the Occasions tab from any
   tab screen, **Then** it navigates to the Occasions List (no longer "coming soon"); the
   Transactions and Settings tabs keep their "coming soon" state.

---

### User Story 3 - View an occasion's details (Priority: P2)

A user taps an occasion in the list to see its details and the transactions linked to it.

**Why this priority**: The export row has a chevron, so a row leads somewhere; Occasion Details is
also where edit and delete live (Q3).

**Independent Test**: Tap an occasion row; Occasion Details opens with that occasion's title,
type, date (if any), notes (if any), and the linked-transactions area; back returns to the list.

**Acceptance Scenarios**:

1. **Given** the Occasions List, **When** the user taps an occasion, **Then** Occasion Details
   opens with the shared AppHeader in its detail form (back action, the occasion title as header
   title, `type • date` as subtitle — date omitted when unset, edit icon action) and no
   BottomNavigation (DESIGN.md §19), following the Person Details layout pattern (DESIGN.md §28).
2. **Given** Occasion Details in Arabic, **When** the user uses the back action, **Then** the back
   icon points in the RTL-correct direction and returns to the Occasions List.
3. **Given** an occasion with notes, **Then** a notes card shows them (same card pattern as the
   Person Details notes card); **Given** no notes, **Then** no notes card is shown.
4. **Given** an occasion with no linked transactions (always the case until the Transactions
   feature exists), **Then** the linked-transactions area shows the shared EmptyState
   ("no transactions") — never mock or sample transactions. When Transactions exists, the area
   lists the linked transactions with the canonical `TransactionRow` (DESIGN.md §15); that list is
   built by the Transactions feature.
5. **Given** Occasion Details, **Then** a full-width `destructive-outline` delete Button sits at
   the bottom of the screen (Person Details pattern) and no "record transaction" action is shown
   until the Transactions feature exists.

---

### User Story 4 - Edit an occasion (Priority: P2)

A user corrects an occasion's title, type, date, or notes.

**Why this priority**: Typos and late-known dates are common; DESIGN.md defines one combined
Add/Edit Occasion form (§34). Lower than adding because the list works without it.

**Independent Test**: Open an occasion, edit, change title and date, save; the list shows the new
values and re-sorts by the new date.

**Acceptance Scenarios**:

1. **Given** Occasion Details, **When** the user taps the header edit action, **Then** the same
   Add/Edit Occasion form opens pre-filled (including the saved type), with an edit title (copy set in localization, e.g. `تعديل المناسبة`).
2. **Given** the edit form, **When** the user changes values validly and saves, **Then** the change
   is stored, success feedback appears, and every place showing the occasion shows the new values
   without a manual refresh.
3. **Given** the edit form, **When** the user clears the title and saves, **Then** the save is
   blocked with the same validation error as when adding.
4. **Given** an occasion with a date or notes, **When** the user clears it and saves, **Then** the
   occasion no longer has it.
5. **Given** the edit form, **When** the user closes it without saving, **Then** nothing changes.

---

### User Story 5 - Delete (archive) an occasion (Priority: P3)

A user removes an occasion they no longer want in their list, without losing any history that
references it.

**Why this priority**: List hygiene; not needed for the core ledger. Behavior fixed by Q1:
deleting archives.

**Independent Test**: Open an occasion, choose delete, confirm; it disappears from the list and is
kept as archived, not removed.

**Acceptance Scenarios**:

1. **Given** Occasion Details, **When** the user taps the delete button, **Then** the shared Dialog
   asks for confirmation, clearly states the consequence (the occasion leaves the list; past
   records are kept), and offers Cancel and a destructive confirm.
2. **Given** the dialog, **When** the user cancels, **Then** nothing changes.
3. **Given** the dialog, **When** the user confirms, **Then** the occasion is archived, no longer
   appears in the Occasions List, its search results, or occasion selection when recording a new
   transaction, the user returns to the list, and success feedback is shown.
4. **Given** an archived occasion, **When** anything that references it is shown (a past
   transaction, once Transactions exists), **Then** the occasion's title still resolves and
   displays correctly.
5. **Given** an archived occasion, **Then** the app offers no archived-occasion list and no
   restore action (Persons precedent); the record is kept.

---

### Edge Cases

- **Optional date**: an occasion may have no date (export label `تاريخ المناسبة (اختياري)`).
  Undated occasions show the type alone in the caption and sort after dated ones.
- **Future and past dates**: both allowed (an upcoming wedding can be recorded ahead of time). No
  date range limit beyond what the shared date selector offers.
- **Same titles**: titles are not unique; the `type • date` caption tells same-title occasions
  apart.
- **Whitespace / length**: title and notes are trimmed; a title of only spaces is empty; a title
  over the maximum length (set in planning) and notes over 500 characters (same limit as Persons
  notes) are rejected with a localized message. Long titles truncate in rows. Notes keep line
  breaks.
- **Mixed scripts**: an Arabic title in the English UI (and the reverse) displays in its own
  direction without flipping the row.
- **Dates and digits**: dates are shown in the active language's format (e.g. `12 يوليو 2025` in
  Arabic); no relative wording ("الأسبوع الماضي") is required.
- **Archived by mistake**: there is no restore in MVP, so the delete confirmation must make the
  consequence clear before the user confirms.
- **Stale occasion**: if an occasion was archived (e.g. on another device) while still on screen, a
  later action on it shows a localized message and returns to the list instead of failing silently.
- **Double submit**: repeated save taps create only one occasion.
- **Session expiry mid-action**: handled by the existing Authentication behavior; entered data is
  not silently discarded before the user is told.
- **No "closed" state**: an occasion never becomes closed or locked (ADR-015).
- **Account deletion**: the user's occasions are part of the owned data permanently deleted with
  the account (ADR-016); the mechanism belongs to Authentication and is not changed here.

## Requirements *(mandatory)*

### Functional Requirements

**Data and ownership**

- **FR-001**: The system MUST let a signed-in user create an occasion with a required title and a
  required type.
- **FR-002**: Every occasion MUST belong to exactly one user; a user MUST only be able to see,
  create, change, or remove their own occasions, enforced by the data store itself, not only by the
  app (Constitution IV, `specs/security.md`).
- **FR-003**: The system MUST NOT require occasion titles to be unique and MUST NOT offer duplicate
  detection or merging.
- **FR-004**: The system MUST trim title and notes, reject an empty title, a title over the maximum
  length, and notes over 500 characters, with concise localized validation messages.
- **FR-005**: The type MUST be exactly one value from this fixed, localized list (Q2): Wedding
  (`زفاف / فرح`), Engagement (`خطوبة`), Marriage contract (`كتب كتاب / عقد قران`), Newborn
  celebration (`سبوع / عقيقة`), Birthday (`عيد ميلاد`), Other (`أخرى`). Users MUST NOT be able
  to enter a custom type name. The stored value is language-independent; the displayed name comes
  from translation resources.
- **FR-005a**: The type MUST start unselected in the Add form and MUST be chosen explicitly; saving
  without a type MUST be blocked with a concise localized validation message. The system MUST NOT
  silently preselect or default a type.
- **FR-006**: The date MUST be optional and, when set, a calendar date (no time). Notes MUST be
  optional free text.
- **FR-007**: The system MUST NOT store any occasion data beyond title, type, optional date,
  optional notes, archived status, and record timestamps. Occasions have no
  "closed" state (ADR-015) and no link to Persons.

**Occasions List**

- **FR-008**: The Occasions List MUST be a root/tab screen reached from "المناسبات" in the
  canonical BottomNavigation, composed per the `occasions_list` export and DESIGN.md §33: root
  AppHeader (title, add action), shared SearchInput (no filter control), section header with the
  derived total and sort note, occasion rows on one grouped surface, footnote.
- **FR-009**: Each row MUST show a type-specific non-directional icon, the title, a caption of the
  localized type and the formatted date (date omitted when unset), and a badge with the number of
  linked transactions derived from real transactions — never stored or sample numbers. Until the
  Transactions feature exists, every count is zero and the badge shows its zero state (copy set in
  localization). The whole row is one pressable target with a direction-aware chevron.
- **FR-010**: Order MUST be newest occasion date first, then undated occasions newest-created
  first. No other sort or filter is added.
- **FR-011**: Users MUST be able to search by part of the title (ignoring case and surrounding
  spaces; same Arabic letter-variant matching as Persons search); the shared "search no results"
  state MUST appear when nothing matches, with a way to clear the search.
- **FR-012**: With no occasions, the shared EmptyState MUST appear with a way to add one.
- **FR-013**: The list MUST show a non-blocking loading state and, on failure, a localized error
  with manual retry.
- **FR-014**: Shipping this feature MUST take the Occasions tab out of the "coming soon" state
  (DESIGN.md §19); Transactions and Settings stay "coming soon". No other change to the shared
  navigation shell. Persons screens change only through the approved B2 extraction (shared
  `FormScreen` and `NotesCard`, `plan.md` §Review decisions), with no visual, behavioral,
  navigation, or accessibility regression.

**Add / Edit**

- **FR-015**: Adding and editing MUST use one shared Add/Edit Occasion form built from the shared
  input family, shared selectors and shared Button, with the shared AppHeader and no
  BottomNavigation, per the `add_edit_occasion_unified_inputs` export and DESIGN.md §10/§34: form
  header (close, title `إضافة مناسبة جديدة`, caption `دفتر المناسبات`), identity header (icon well,
  caption `توثيق مناسبة لجمع وحصر معاملات النقطة`), one grouped form surface with title
  (`اسم المناسبة *`, placeholder `مثال: فرح أحمد ومنى`), type selector (`نوع المناسبة *`,
  unselected placeholder until chosen — the export's `زفاف / فرح` is a sample value), date
  selector (`تاريخ المناسبة (اختياري)`), notes (`ملاحظات (اختياري)`, multiline, placeholder
  `المكان أو قاعة الاحتفال، تفاصيل أخرى...`), the info note `يمكنك ربط أي معاملة نقدية بهذه
  المناسبة مباشرة أثناء التسجيل.`, and the `حفظ المناسبة` save button pinned to the bottom.
- **FR-016**: The type selector and date selector MUST be the shared input-family selector
  presentation (DESIGN.md §10 FormSelector / date selector) — no outlined selector cards, no
  Occasions-specific selector style. The date selector MUST let the user clear a chosen date.
- **FR-017**: A successful save MUST show the shared success feedback ("تم حفظ المناسبة" / English
  equivalent) and be reflected everywhere the occasion is shown without manual refresh.
- **FR-018**: A failed save MUST keep the entered data, show a localized error, and allow retry.
- **FR-019**: Repeated save taps during a save MUST NOT create duplicates.

**Occasion Details**

- **FR-020**: Tapping an occasion row MUST open Occasion Details (Q3), built only from shared
  components and the Person Details patterns (DESIGN.md §28): detail AppHeader (back, occasion
  title, `type • date` subtitle, edit icon action), notes card only when notes exist, the
  linked-transactions area, and a full-width `destructive-outline` delete Button at the bottom; no
  BottomNavigation.
- **FR-020a**: The linked-transactions area MUST come only from real transactions linked to the
  occasion. With none (the only possible state until Transactions exists) it MUST show the shared
  EmptyState ("no transactions"). Mock, sample, or placeholder transactions, occasion money
  totals, and a "record transaction" action are prohibited in this feature.

**Delete (archive)**

- **FR-021**: Deleting MUST require confirmation through the shared Dialog (DESIGN.md §23) with a
  clear consequence message, Cancel, and a destructive confirm.
- **FR-022**: Deleting an occasion MUST archive it, never physically remove it (Q1). Archived
  occasions MUST NOT appear in the Occasions List, its search results, or any active
  occasion-selection flow, but MUST still resolve by title wherever existing records reference
  them. No transaction is ever changed or deleted because an occasion is archived
  (Constitution III, ADR-011).
- **FR-022a**: MVP MUST NOT offer an archived-occasion list or a restore action. Archived occasions
  are kept, not physically removed (except through account deletion, ADR-016).

**Localization, RTL, accessibility, theming**

- **FR-023**: All user-facing text, including type names, MUST come from Arabic and English
  translation resources; no hardcoded copy.
- **FR-024**: Layout MUST mirror correctly between Arabic (RTL) and English (LTR); directional icons
  (back, chevrons) mirror, non-directional icons (type icons, close, calendar, tag) do not.
- **FR-025**: Dates and counts MUST use locale-aware formatting.
- **FR-026**: Controls MUST have accessible labels and adequate touch targets; type icons are
  decorative (the type is also given as text); forms stay usable with the keyboard open.
- **FR-027**: All Occasions screens MUST work in light, dark, and system themes using semantic
  tokens only.

### Key Entities

- **Occasion**: a social event context (wedding, birthday, …) that groups related transactions.
  Attributes: title (required, not unique), type (required, one of six fixed values), date
  (optional calendar date), notes (optional free text), active/archived status, created and
  last-updated times. Owned by exactly one user. Never physically deleted except through account
  deletion. Has zero or more linked Transactions (link added by the Transactions feature, always
  optional — ADR-011). No "closed" state (ADR-015). No link to Persons.
- **Transaction** (future, `004`): may reference one occasion; the linked-transaction count on a
  row is derived from it, never stored.
- **User / Profile** (existing): owner of occasions.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A signed-in user can add an occasion (open form → type title → save) in under
  20 seconds.
- **SC-002**: With 200 saved occasions, a user finds one by typing part of its title and sees the
  list update as they type, without a noticeable wait.
- **SC-003**: In isolation tests with two accounts, 0 of the other account's occasions are visible,
  creatable, editable, or removable from the first account.
- **SC-004**: 100% of archived occasions are absent from the list, search, and selection flows,
  and 100% of records referencing an archived occasion still show its title.
- **SC-005**: Every Occasions screen passes the DESIGN.md §54 checklist in Arabic (RTL) and English
  (LTR), light and dark, with zero hardcoded user-facing strings.
- **SC-006**: After a failed save, 100% of entered data is still present and the save can be
  retried without retyping.
- **SC-007**: 100% of linked-transaction counts shown are backed by real stored transactions (zero
  until Transactions exists); no screen shows sample data.

## Assumptions

- Authentication and the Persons-era shared design system (AppHeader, Button, grouped TextInput,
  SearchInput, EmptyState, Dialog, Toast, BottomSheet, BottomNavigation with coming-soon state) are
  reused. Authentication is not changed. Persons behavior, appearance, navigation, and
  accessibility are not changed; its form and details screens only switch to the shared
  `FormScreen` and `NotesCard` extracted from them (approved B2). Enabling the Occasions tab
  (FR-014) is the only touch on the shared navigation shell.
- The Stitch exports are the visual and functional reference for the two exported screens
  (consistent with the 2026-10-21 Persons decision); export values map to the typed tokens, which
  win where they differ (font Tajawal, shadows). The export's `occasions_list` shows no filter
  control and no filter chips, so none are added.
- The form's date starts empty (no date) rather than pre-filled with today as in the export's
  sample value, because the field is marked optional; the user picks a date or leaves it empty.
  The type starts unselected and is required (`*`) (Clarifications 2026-10-22).
- Dates are shown formatted (`12 يوليو 2025`), not relative; the export's `الأسبوع الماضي` is not
  required.
- The row count badge follows the Persons precedent (ship derived data from day one, show the
  correct zero state, never sample data).
- The info note about linking transactions refers to the Transactions feature's occasion selector;
  this feature builds no linking.
- Edit-mode visuals are not exported; edit uses the add layout with an edit title (Persons
  precedent).
- Not in the exports, built from shared patterns (DESIGN.md §43): loading, load error, empty list,
  search no results, save error, delete confirmation, dark mode, English LTR, edit mode, the type
  picker's open state, the date picker's open state, and the whole Occasion Details screen (Q3;
  layout follows Person Details / `person_details_canonical`, without its Balance Summary).
- MVP has no offline mode; saving requires a connection and fails gracefully with retry.
- Out of scope: any Transactions functionality (recording, linking, listing, totals per occasion),
  occasion-level money totals or analytics, filters/sort options beyond FR-010, occasion
  "closed" state, archived-occasion list, restore, attaching persons/guests to an occasion,
  reminders or notifications (Constitution IX), photos/attachments, sharing occasions, recurring
  occasions, custom type names, and type management.
