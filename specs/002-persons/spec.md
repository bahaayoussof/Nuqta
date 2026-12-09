# Feature Specification: Persons

**Feature Branch**: `002-persons`

**Created**: 2026-10-20

**Status**: Approved 2026-10-20; aligned with Stitch exports and design decisions DA1–DA7 approved
2026-10-20. **Scope revised 2026-10-21**: DA1–DA6 reversed — the Stitch exports' filter chips,
filter sheet, relationship, notes, row caption, call action and five-tab bar are now in scope
(see §Clarifications, Session 2026-10-21). DA7 unchanged.

**Input**: User description: "Start the next Nuqta feature: Persons, using the existing Spec Kit SDD
workflow — based strictly on the approved project requirements and documentation; apply the Arabic
RTL / English LTR and UI/UX rules; identify missing product decisions instead of inventing
functionality."

**Sources**: `specs/README.md` (Planned Feature Order #2, Feature Dependencies),
`specs/product.md` (journeys "add person", "view person balance/history"),
`specs/domain-model.md`, `specs/data-model.md` (`persons`), `specs/decisions.md` (ADR-012
archive, ADR-016 account deletion, ADR-017 non-unique names), `specs/security.md`,
`specs/localization.md`, `specs/design-system.md`, `files/design/DESIGN.md` §16 PersonRow,
§17 Balance Summary, §19 BottomNavigation, §20 SearchInput, §21 EmptyState, §23 Dialog,
§24 Toast, §27 Persons List, §28 Person Details, §32 Add/Edit Person, §43 Shared States,
§45–47, §50. Visual references (Stitch exports, primary for these screens):
`files/design/exports/persons_list_canonical/`, `person_details_canonical/`, `add_edit_person/`.

## Clarifications

### Session 2026-10-20

- Q: Does this feature ship the PersonRow balance and the Person Details balance summary +
  transaction history, or leave them to Transactions/Balances? → A: Ship them from day one. Show
  only real derived data; until Transactions exists, show the correct zero/empty states. No mock
  transactions and no stored balance.
- Q: Which optional contact info does MVP collect? → A: Name is required; phone number is
  optional. No other contact fields.
- Q: Can archived persons be seen again or restored? → A: No. Delete archives the person; there is
  no archived-person list and no restore action in MVP. Archived records and every reference to
  them are preserved (ADR-012).

### Session 2026-10-21 (scope revision — Stitch exports are the approved functional reference)

The product decision changed: `files/design/exports/` is the approved visual **and functional**
reference for Persons. DA1–DA6 of 2026-10-20 are superseded as follows; DA7 stays.

- DA1 (revised): balance filter chips `الكل (n)` / `عنده (n)` / `عليك (n)` / `خالص (n)` ship on the
  Persons List. The search filter (`tune`) control opens a new shared `BottomSheet` with the same
  four balance options (shared `SegmentedControl`), Apply, Clear and Close. Chips and sheet show
  and change one shared filter value. The sheet holds only the four balance filters — the
  Transactions sheet's type/person/occasion/period fields are not copied.
- DA2 (revised): optional free-text relationship (`الصلة (اختياري)`, max 50 characters) as its
  own field in the Add/Edit form, between phone and notes (the export has no input for it).
  Shown in the row caption and before the phone in the Person Details header subtitle. Search
  matches name or relationship (export placeholder `ابحث بالاسم أو الصلة...`).
- DA3 (revised): optional notes (`ملاحظات (اختياري)`, multiline, max 500 characters) in the form;
  `ملاحظات التواصل` card on Person Details, shown only when notes exist.
- DA4 (revised): the PersonRow caption line shows the relationship only, hidden when there is
  none. The export's `• last activity / occasion` part is not stored data; the Transactions
  feature may add it from real transactions.
- DA5 (revised): call icon action in the Person Details header when the person has a phone; it
  opens the device dialer with the number (no in-app calling, no SMS). A dialer that cannot open
  shows a localized error.
- DA6 (revised): BottomNavigation shows all five tabs in the canonical order. Unbuilt tabs
  (Transactions, Occasions, Settings) are shown dimmed (`textDisabled`), announced as disabled
  with a "coming soon" hint, never navigate, and on tap show a short Toast `هذه الميزة قريباً`.
  No placeholder screens.
- Kept: "record transaction" CTA stays out until the Transactions feature (not part of DA1–DA6;
  it would lead nowhere).
- Planning details (set in planning, not product decisions): chip counts are over all active
  persons (not narrowed by search); search and balance filter combine; the no-results action
  clears both; in the sheet, Clear resets the choice to `الكل` without closing, Apply commits and
  closes, Close/back/overlay discards the unapplied choice; the notes placeholder drops the
  export's `صلة القرابة،` (relationship has its own field).

### Session 2026-10-20 (design alignment with Stitch exports — DA1–DA6 superseded 2026-10-21)

- Q (DA1): Add the exported balance filter chips and search filter button? → A: Deferred until
  balances/transactions make them useful. Keep name search.
- Q (DA2): Add the exported relationship field ("الصلة")? → A: No. Data stays name + optional phone.
- Q (DA3): Add notes (form field, `ملاحظات التواصل` card)? → A: No.
- Q (DA4): Show the exported second line in PersonRow (relationship/activity/occasion)? → A: No.
  PersonRow stays name, balance amount, badge.
- Q (DA5): Add the call button on Person Details? → A: Deferred. The phone is for identification
  only.
- Q (DA6): Show all five tabs before their features exist? → A: No. Only Home and Persons as
  functional tabs; the rest arrive with their features.
- Q (DA7): Where is the delete action (absent from the export)? → A: At the bottom of Person
  Details, shared `destructive-outline` Button, opening the approved confirmation Dialog.
- Approved: optional extensions to shared `AppHeader`, `Button`, `TextInput` and a new shared
  `FormGroup`; Authentication screens stay visually and behaviorally unchanged.
- Approved: edit-screen title `تعديل بيانات الشخص`.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Add a person (Priority: P1)

A signed-in user adds someone they exchange money with (for example a relative or friend), with a
required name and an optional phone number, so that person can later be picked when recording a
transaction.

**Why this priority**: "Add person" is an approved primary journey, and every Transaction must
reference exactly one Person (`specs/domain-model.md`). Nothing downstream works without it.

**Independent Test**: Sign in, open the Add Person form, enter a name, save; the person appears in
the Persons List and still appears after the app is closed and reopened.

**Acceptance Scenarios**:

1. **Given** a signed-in user on the Add Person form, **When** they enter a valid name and save,
   **Then** the person is stored under their account, a localized success feedback appears
   ("تم حفظ الشخص" in Arabic), and the user returns to where they started with the new person
   visible.
2. **Given** the Add Person form, **When** the user tries to save with an empty or
   whitespace-only name, **Then** the save is blocked and a concise localized error is shown next
   to the name field; no person is created.
3. **Given** a person named "محمد" already exists, **When** the user adds another person named
   "محمد", **Then** the second person is created as a separate person (names are not unique —
   ADR-017) and no duplicate warning or merge is offered.
4. **Given** the Add Person form with data entered, **When** saving fails (no connection or server
   error), **Then** the entered data is kept, a localized error is shown, and the user can retry.
5. **Given** the Add Person form, **When** the user closes it without saving, **Then** no person is
   created.
6. **Given** the Add Person form, **When** the user enters a name and a valid phone number and
   saves, **Then** the person is stored with that phone number; **When** the phone field is left
   empty, **Then** the person is stored with no phone number.
7. **Given** the Add Person form, **When** the user enters an invalid phone number and saves,
   **Then** the save is blocked and a concise localized error is shown next to the phone field.
8. **Given** the Add Person form, **When** the user also enters a relationship (e.g. `صديق مقرب`)
   and notes and saves, **Then** both are stored with the person; **When** either is left empty,
   **Then** it is stored as none. Text over the maximum length is blocked with a localized error.

---

### User Story 2 - Browse and search persons (Priority: P1)

A signed-in user opens the Persons tab to see the people they track and finds one quickly by name.

**Why this priority**: The Persons List is a root/tab screen in the approved navigation
(DESIGN.md §19, §27) and the entry point to every other Persons action.

**Independent Test**: With several persons saved, open the Persons tab, see all active persons,
type part of a name in search, and see only matching persons; clear search and see all again.

**Acceptance Scenarios**:

1. **Given** a signed-in user with saved persons, **When** they open the Persons tab, **Then** they
   see a header with the title, subtitle, and the `ضيف شخص` add action; a search field with a
   filter control; the balance filter chips with counts; a `سجل الأشخاص` section header marked
   `مرتبة أبجدياً`; their active persons in alphabetical order as `PersonRow`s (name,
   relationship caption when saved, derived balance amount, balance badge) on one grouped
   surface; the footnote that balances are calculated from recorded transactions; and the
   canonical five-tab BottomNavigation with "الأشخاص" selected (DESIGN.md §27).
2. **Given** a person with no transactions (always the case until the Transactions feature
   exists), **When** their row is shown, **Then** it shows a zero amount and the neutral `خالص`
   badge — derived from the empty transaction history, not a stored or placeholder value.
3. **Given** a user with no persons, **When** they open the Persons tab, **Then** they see the
   shared EmptyState ("no persons") with a way to add the first person.
4. **Given** the Persons List, **When** the user types part of a person's name, **Then** only
   persons whose name contains that text are shown.
5. **Given** a search with no matches, **When** results are empty, **Then** the shared "search no
   results" state is shown with a way to clear the search.
6. **Given** two users on different accounts, **When** each opens the Persons List, **Then** each
   sees only their own persons — never the other user's.
7. **Given** the Persons List is loading or fails to load, **Then** a non-blocking loading state
   (skeleton/inline activity) is shown while loading, and a localized error with retry on failure.
8. **Given** the Persons List, **When** the user types part of a person's relationship, **Then**
   persons whose relationship contains that text are shown too.
9. **Given** the Persons List, **When** the user taps a balance chip (`عنده`, `عليك`, `خالص`),
   **Then** only persons with that derived balance status are shown and that chip is selected;
   `الكل` shows every active person. Each chip shows the count of active persons in that status
   (until Transactions exists: `الكل` and `خالص` = all persons, `عنده` and `عليك` = 0).
10. **Given** the Persons List, **When** the user taps the filter control in the search field,
    **Then** the shared filter bottom sheet opens with the current balance filter selected;
    **Apply** applies the chosen filter (chips update) and closes; **Clear** resets the choice to
    `الكل`; **Close**, back, or tapping outside closes without changing the filter.
11. **Given** the Persons List, **When** the user taps the Transactions, Occasions, or Settings
    tab, **Then** nothing navigates and a short "coming soon" message is shown; those tabs look
    disabled.

---

### User Story 3 - View a person's details (Priority: P2)

A user opens a person from the list to see that person's details, net balance, and transaction
history.

**Why this priority**: "View person balance/history" is an approved journey; the details screen is
also where edit and delete actions live.

**Independent Test**: Tap a person in the list; the Person Details screen opens with that person's
name, phone number (if saved), the balance summary, and the transaction history area; the back
action returns to the list.

**Acceptance Scenarios**:

1. **Given** the Persons List, **When** the user taps a person, **Then** the Person Details screen
   opens showing that person, with the shared AppHeader and no BottomNavigation (DESIGN.md §28).
2. **Given** Person Details in Arabic, **When** the user uses the back action, **Then** the back
   icon points in the RTL-correct direction and returns to the Persons List.
3. **Given** Person Details, **Then** it shows the canonical balance summary (DESIGN.md §17:
   `صافي الحساب` label, large amount, smaller currency, semantic badge below) with the balance
   derived from that person's transactions.
4. **Given** a person with no transactions, **When** Person Details opens, **Then** the balance
   summary shows zero with the neutral `خالص` badge, and the history area shows the shared
   EmptyState ("no transactions") — never mock or sample transactions.
5. **Given** a person whose relationship and/or phone number was saved, **When** Person Details
   opens, **Then** they are shown under the name in the header (`relationship • phone`, whichever
   exist) so same-name persons can be told apart.
6. **Given** Person Details, **Then** the header offers an edit icon action, and no "record
   transaction" CTA is shown until the Transactions feature exists.
7. **Given** a person with a phone number, **When** Person Details opens, **Then** the header also
   offers a call icon action that opens the device dialer with that number; **Given** no phone
   number, **Then** no call action is shown.
8. **Given** a person with notes, **When** Person Details opens, **Then** a `ملاحظات التواصل` card
   shows the notes; **Given** no notes, **Then** no notes card is shown.

---

### User Story 4 - Edit a person (Priority: P2)

A user corrects or updates a person's saved information.

**Why this priority**: Names get misspelled; DESIGN.md defines a combined Add/Edit Person form
(§32). Lower than adding because the ledger works without it.

**Independent Test**: Open a person, choose edit, change the name and phone number, save; the new
values show on Person Details and the new name in the Persons List.

**Acceptance Scenarios**:

1. **Given** Person Details, **When** the user taps the header edit action, **Then** the same
   Add/Edit Person form opens pre-filled with the person's current information, titled
   `تعديل بيانات الشخص`.
2. **Given** the edit form, **When** the user changes the name to a valid value and saves, **Then**
   the change is stored, success feedback appears, and every place that shows this person shows
   the new name.
3. **Given** the edit form, **When** the user clears the name and saves, **Then** the save is
   blocked with the same validation error as when adding.
4. **Given** a person with a phone number, relationship, or notes, **When** the user clears that
   field and saves, **Then** the person no longer has it.
5. **Given** the edit form, **When** the user closes it without saving, **Then** the person is
   unchanged.

---

### User Story 5 - Delete (archive) a person (Priority: P3)

A user removes a person they no longer want in their list, without losing any past financial
history involving that person.

**Why this priority**: Needed for list hygiene, but not for the core ledger. Behavior is fixed by
ADR-012: deleting a person archives it; nothing is cascade-deleted.

**Independent Test**: Open a person, choose delete, confirm; the person disappears from the Persons
List and the app state shows it was archived, not removed.

**Acceptance Scenarios**:

1. **Given** Person Details, **When** the user taps the delete button at the bottom of the screen,
   **Then** the shared Dialog asks for
   confirmation, clearly explains the consequence (the person leaves the list; past records are
   kept), and offers Cancel and a destructive confirm action.
2. **Given** the confirmation dialog, **When** the user cancels, **Then** nothing changes.
3. **Given** the confirmation dialog, **When** the user confirms, **Then** the person is archived,
   no longer appears in the Persons List, search results, or person selection when recording a
   new transaction, and the user returns to the Persons List with success feedback.
4. **Given** an archived person, **When** anything that references them is shown (for example a
   past transaction, once Transactions exists), **Then** the person's name still resolves and
   displays correctly.
5. **Given** an archived person, **Then** the app offers no archived-person list and no restore
   action; the archived record is kept and stays resolvable from anything that references it.

---

### Edge Cases

- **Same names**: two or more active persons may share a name. The relationship caption in rows
  and the relationship + phone on Person Details tell them apart. How the later person selector
  disambiguates is a Transactions-feature concern.
- **Phone number**: optional; spaces around it are trimmed; an empty field means no phone number.
  Not required to be unique and never verified (no SMS). The only use is the call action, which
  hands the number to the device dialer; the app itself never calls or messages. Accepted format
  and length limits are set in planning.
- **No dialer**: if the device cannot open the dialer (e.g. a tablet without telephony), a
  localized error is shown; nothing else happens.
- **Relationship / notes**: optional free text; leading/trailing spaces are trimmed; empty means
  none; over the maximum length is rejected with a localized message. Notes keep their line
  breaks. Long relationship text truncates in rows and the header subtitle.
- **Filter with no matches**: a balance filter (alone or with search) that matches nobody shows
  the shared no-results state with one action that clears search and filter.
- **Archived by mistake**: there is no restore in MVP, so the delete confirmation must make the
  consequence clear before the user confirms.
- **Whitespace**: leading/trailing spaces in a name are removed before saving; a name made only of
  spaces is treated as empty.
- **Very long names**: a maximum name length applies (value set in planning); longer input is
  rejected with a localized message, and long names never break the row layout (they truncate in
  rows, show in full on Person Details).
- **Mixed-script names**: an Arabic name in the English UI (and the reverse) displays in its own
  natural direction and does not flip the row layout.
- **Search input**: matching ignores leading/trailing spaces and letter case; empty search shows
  all active persons.
- **Archived person opened from a stale screen**: if a person was archived (for example on another
  device) while the user still has it on screen, a later action on it shows a localized message
  and returns the user to the list rather than failing silently.
- **Session expires mid-action**: handled by the existing Authentication session behavior; entered
  form data is not silently discarded before the user is told.
- **Double submit**: tapping save repeatedly creates only one person.
- **Account deletion**: the user's persons (active and archived) are part of the owned data
  permanently deleted when the account is deleted (ADR-016); that mechanism is owned by the
  Authentication feature and is not changed here.

## Requirements _(mandatory)_

### Functional Requirements

**Data and ownership**

- **FR-001**: The system MUST let a signed-in user create a person with a required name.
- **FR-002**: Every person MUST belong to exactly one user, and a user MUST only be able to see,
  create, change, or archive their own persons. This MUST be enforced by the data store itself,
  not only by the app (Constitution IV, `specs/security.md`).
- **FR-003**: The system MUST NOT require person names to be unique and MUST NOT offer duplicate
  detection or merging (ADR-017).
- **FR-004**: The system MUST trim leading/trailing whitespace from names and reject empty names
  and names over the maximum length, with concise localized validation messages.
- **FR-005**: The system MUST let the user optionally store one phone number per person, entered
  with the shared phone input, and reject an invalid phone number with a concise localized
  validation message. An empty phone field MUST store no phone number.
- **FR-006**: The system MUST NOT store any person data beyond name, the optional phone number,
  the optional relationship (≤ 50 characters), optional notes (≤ 500 characters), archived
  status, and record timestamps — no other contact fields (`specs/security.md` §Privacy).
- **FR-006a**: The system MUST let the user optionally store a free-text relationship and free-text
  notes per person, trimmed, empty stored as none, over-length rejected with a localized message.

**Persons List**

- **FR-007**: The Persons List MUST be a root/tab screen reachable from the "الأشخاص" item of the
  canonical BottomNavigation, composed per DESIGN.md §27: root AppHeader (title `الأشخاص`,
  subtitle, `ضيف شخص` add action), SearchInput with the filter control, balance filter chips with
  counts, section header (`سجل الأشخاص` / `مرتبة أبجدياً`), `PersonRow`s on one grouped surface
  showing name, relationship caption (when saved), derived balance amount (number only), and
  balance badge (§16), and the balance footnote.
- **FR-008**: The Persons List MUST show only active (non-archived) persons by default (ADR-012).
- **FR-009**: The Persons List MUST NOT show avatars, initials, transaction counts, last-transaction
  dates, occasions, or other analytics (DESIGN.md §16, §27). The row caption shows stored
  relationship text only.
- **FR-010**: Users MUST be able to filter the list by typing part of a name or relationship; the
  shared "search no results" state MUST appear when nothing matches, with a way to clear the
  search and filter.
- **FR-010a**: Users MUST be able to filter by derived balance status (all / positive / negative /
  settled) from the chips and from the shared filter bottom sheet opened by the search field's
  filter control; both show and change the same filter. Chip counts MUST come from the derived
  balances of active persons — never stored or sample numbers.
- **FR-011**: When the user has no active persons, the shared EmptyState MUST appear with a way to
  add a person.
- **FR-012**: The Persons List MUST show a non-blocking loading state while loading and a
  localized error with a manual retry if loading fails.

**Add / Edit**

- **FR-013**: Adding and editing MUST use one shared Add/Edit Person form built from the shared
  input family and shared Button, with the shared AppHeader and no BottomNavigation; the form
  stays minimal (DESIGN.md §32): form AppHeader (close, title, `دفتر الأشخاص` caption), identity
  header, name (`الاسم بالكامل *`), phone (`رقم الموبايل (اختياري)`), relationship
  (`الصلة (اختياري)`) and notes (`ملاحظات (اختياري)`, multiline) in one grouped form surface
  (§10), the info note that the balance appears after the first transaction, and the
  `حفظ الشخص` save button pinned to the bottom.
- **FR-014**: A successful save MUST show the shared success feedback ("تم حفظ الشخص" / English
  equivalent) and the change MUST be reflected everywhere the person is shown without a manual
  refresh.
- **FR-015**: A failed save MUST keep the entered data, show a localized error, and allow retry
  (DESIGN.md §43 Save error).
- **FR-016**: Repeated taps on save while a save is in progress MUST NOT create duplicate persons.

**Person Details**

- **FR-017**: Tapping a person MUST open Person Details with the shared AppHeader (back action) and
  no BottomNavigation, show the person's name as the header title with `relationship • phone`
  (whichever are saved) as its subtitle, offer edit as a header icon action and — when a phone
  number is saved — a call icon action that opens the device dialer, show the `ملاحظات التواصل`
  notes card when notes are saved, and offer delete as a full-width `destructive-outline` Button
  at the bottom of the screen (DESIGN.md §28).
- **FR-018**: Person Details MUST show the canonical Balance Summary (DESIGN.md §17) and the
  person's transaction history using the canonical `TransactionRow` (§15) — no Persons-specific
  variants.
- **FR-018a**: Balance and history MUST come only from the person's real transactions. With no
  transactions (the only possible state until the Transactions feature exists), the balance MUST
  show zero with the neutral `خالص` badge and the history MUST show the shared EmptyState
  ("no transactions"). Mock, sample, or placeholder transactions and stored balances are
  prohibited.

**Delete (archive)**

- **FR-019**: Deleting a person MUST archive it, never physically remove it, so any financial
  history that references it stays intact (ADR-012).
- **FR-020**: Deleting MUST require confirmation through the shared Dialog with a clear consequence
  message, Cancel, and a destructive confirm action (DESIGN.md §23).
- **FR-021**: Archived persons MUST NOT appear in the Persons List, its search results, or active
  person-selection flows, but MUST still resolve by name wherever existing records reference them.
- **FR-021a**: MVP MUST NOT offer an archived-person list or a restore action. Archived persons
  MUST be kept, not physically removed (except through account deletion, ADR-016).

**Balance semantics (wherever a person balance is shown)**

- **FR-022**: A person's balance MUST be derived from that person's transactions as
  `total_received − total_paid` and never stored or edited directly (Constitution III,
  `specs/domain-model.md`).
- **FR-023**: Positive, negative, and zero balances MUST be communicated by text label as well as
  color (received/green, paid/red, settled/neutral), never by color or left/right position alone.
- **FR-024**: Balance wording MUST express the same sign and meaning in the Persons List badge and
  the Person Details summary, in Arabic and English. The approved labels are `عنده` / `عليك` /
  `خالص` (PersonRow, §16) and `ليك فلوس` / `عليك فلوس` / `خالص` (Balance Summary, §17);
  `متعادل` MUST NOT be used.

> **Superseded 2026-12-03 by `specs/005-transactions/spec.md` FR-030 (Q1, R1, R3)** for the
> sign-to-label and sign-to-color pairing in FR-023/FR-024: positive balance (user owes the person)
> = `عليك` / `عليك فلوس`, paid/red; negative (person owes the user) = `عنده` / `ليك فلوس`,
> received/green; chips in status order `الكل / عليك / عنده / خالص`. The rules "label as well as
> color", "same meaning in badge and summary" and "never `متعادل`" still apply.

**Localization, RTL, accessibility**

- **FR-025**: All user-facing text MUST come from translation resources in Arabic and English; no
  hardcoded copy.
- **FR-026**: Layout MUST mirror correctly between Arabic (RTL) and English (LTR); directional icons
  (back, chevrons) mirror, non-directional icons (e.g. delete) do not.
- **FR-027**: Amounts MUST use locale-aware number formatting. The Person Details balance summary
  shows the user's profile currency (default EGP, `ج.م` in Arabic) as a smaller, secondary label
  after the number; `PersonRow` shows the number only, without a currency label (DESIGN.md §16,
  §17, per the export).
- **FR-028**: Interactive controls MUST have accessible labels and adequate touch targets; forms
  MUST stay usable with the keyboard open; validation feedback MUST be clear.
- **FR-029**: All Persons screens MUST work in light, dark, and system themes using semantic tokens
  only.

**Navigation shell**

- **FR-030**: The BottomNavigation MUST show all five canonical tabs (DESIGN.md §19). Tabs whose
  feature is not built MUST look disabled, be announced as disabled with a "coming soon" hint,
  never navigate or open a placeholder screen, and show a short localized "coming soon" Toast
  when tapped.

### Key Entities

- **Person**: someone the user exchanges money with; not an app user and has not consented to
  being stored, so data is minimal. Attributes: name (required, not unique), phone number
  (optional, not unique), relationship (optional free text), notes (optional free text),
  active/archived status, created and last-updated times. Owned by exactly
  one user. Has many Transactions (added by the Transactions feature); its balance is derived from
  them, never stored. Never physically deleted except through account deletion.
- **User / Profile** (existing, from Authentication): owner of persons; holds the preferred
  currency used for any amount display.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A signed-in user can add a new person (open form → type name → save) in under
  20 seconds.
- **SC-002**: With 200 saved persons, a user can find a specific person by typing part of the name
  and see the filtered list update as they type, without a noticeable wait.
- **SC-003**: In isolation tests with two accounts, 0 of the other account's persons are visible,
  creatable, editable, or archivable from the first account.
- **SC-004**: 100% of archived persons are absent from the Persons List and active selection, and
  100% of records referencing an archived person still show that person's name.
- **SC-005**: Every Persons screen passes the DESIGN.md §54 checklist in Arabic (RTL) and English
  (LTR), in light and dark themes, with zero hardcoded user-facing strings.
- **SC-006**: After a failed save, 100% of entered data is still present and the save can be retried
  without retyping.
- **SC-007**: For 100% of persons with no transactions, the Persons List row and Person Details
  show zero with `خالص`, and Person Details shows the empty history state; no screen ever shows a
  transaction or balance that is not backed by real stored transactions.

## Assumptions

- Authentication (`001-authentication`) provides the signed-in user and profile; Persons screens
  live only in the authenticated area. Its spec and remaining deferred tasks are not changed here.
- MVP has no offline mode (`specs/product.md` out of scope: custom offline sync); saving requires a
  connection and fails gracefully with retry.
- The user-facing action is called "delete" (حذف) in line with DESIGN.md §23 delete confirmation;
  the system behavior behind it is archive (ADR-012). Final copy is set in localization.
- "Grouped PersonRows" (DESIGN.md §27) are rows on one shared grouped surface. List order is
  alphabetical by name for the active language (confirmed by the export's `مرتبة أبجدياً`); no
  other sorting is added. Filters are the four balance statuses only (DA1 revised); search is by
  name or relationship.
- Search matches by "name contains" text; Arabic letter-variant normalization (e.g. أ/ا/إ, ة/ه) is
  a planning detail, not a new product capability.
- The Home secondary CTA "ضيف شخص" (DESIGN.md §25) belongs to the Dashboard feature; this feature
  provides the Add Person form it will open.
- Other BottomNavigation tabs (Transactions, Occasions, Settings) belong to their own features;
  until built they are shown in the disabled "coming soon" state (DA6 revised, FR-030). The
  Account screen stays reachable from Home; the Settings tab does not open it.
- Stitch exports exist for Persons List, Person Details, and Add Person (add mode only). They are
  the primary visual reference for those screens; DESIGN.md §16, §17, §19, §20, §27, §28, §32 and
  §10 (grouped form surface) record their layout. Export values are mapped to the existing typed
  tokens (`src/design-system/tokens.ts`, Component Showcase), which win where they differ (DESIGN.md
  §2) — e.g. font family (exports use Cairo, tokens use Tajawal — DESIGN.md §8, changed 2026-10-21 from Noto Sans), shadow strength, and the
  export's `0.00` vs `500` zero formatting (one locale-aware format is used for all amounts).
- Not in the exports and therefore built from the shared patterns (DESIGN.md §43) without new
  visuals: loading, load error, empty list, search no results, empty history, save error, delete
  confirmation, dark mode, English LTR, the edit-mode form (same layout as add, edit title), the
  relationship input (styled like the other grouped fields), the "coming soon" tab state, and
  the Persons filter sheet (layout follows `filter_bottom_sheet_canonical`: handle, `tune` icon +
  title, close, `SegmentedControl` section, Apply + Clear buttons).
- The export's decorative blurred blob in the balance card is not adopted (decoration only; needs a
  blur dependency; status by color alone).
- The "record transaction" CTA on Person Details (DESIGN.md §28) opens the Add Transaction screen,
  which belongs to the Transactions feature. This feature does not show a CTA that leads nowhere;
  the Transactions feature adds it to Person Details.
- Out of scope: duplicate detection/merge (ADR-017), importing from phone contacts, avatars/photos,
  sharing persons between users, contact fields other than one phone number, phone verification,
  in-app calling or messaging (the call action only opens the device dialer), a fixed
  relationship list, filters other than the four balance statuses, last-activity/occasion text
  in rows (until Transactions provides real data), screens for unbuilt tabs, an archived-person
  list, restoring archived persons, and any analytics.
