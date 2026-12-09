# Feature Specification: Transactions

**Feature Branch**: `feature/005-transactions` (not created — branch creation needs an explicit user request, Constitution X)

**Created**: 2026-12-03

**Status**: Draft (re-approval needed) — re-scoped by the 2026-12-03 split into 007 / 005 / 006; the earlier approval of the combined spec no longer covers this version. Implementation not authorized.

**Input**: User description: "Prepare Feature 005 (Transactions) through the existing Spec Kit workflow. Transactions must integrate with the existing offline-first architecture; no second local database or synchronization mechanism; preserve architectural boundaries, Arabic-first RTL and English, the shared design system, accepted ADRs and domain invariants."

**Scope after the 2026-12-03 split** (user-approved migration map): 005 **stores and queues**
transactions in the existing per-account store and outbox **without syncing them** — a hold rule
(FR-018h) keeps every queued transaction change unsent until 006 replaces it with the dependency
rule. 005 is an **internal milestone**: it is never released alone and **must release together
with [006 Transactions Sync](../006-transactions-sync/spec.md)**. [007 Local Store Safety](../007-store-safety/spec.md)
is delivered first; 005 relies on its schema detection and removal path. Moved parts are marked
_(moved to 006/007)_ where they used to be; IDs are kept.

## Context

Transactions are the product's core and its financial source of truth (Constitution III, ADR-008):
each one records money **received** from a person or **paid** to a person, on one date, optionally
for one occasion. Persons (002) and Occasions (003) already exist and already reserve their
integration points: Persons shows a balance and a transaction history derived from a
transactions source that is still empty, Occasions shows a linked-transaction count that is still
zero. Offline-First (004) made Persons and Occasions work without a connection through one
per-account on-device store and one queue of pending changes that is synchronized with the server.

This feature adds transactions **inside that same offline-first model** and makes the reserved
Persons/Occasions integration points real (Q2). Synchronizing transactions — and the Constitution
IX / ADR-022 approval for it (P2) — is in [006](../006-transactions-sync/spec.md); this feature stores
and queues them only.

A decision deferred by an earlier feature is resolved here:

- **002 Persons plan D1 — balance wording**: resolved by Q1 (FR-030).
- **004 research R6 / data-model §6 — cross-record ordering**: _(moved to 006 — FR-021–FR-021d)_.

The lost-response mechanism for transactions (FR-019a–FR-019f) is _(moved to 006)_.

### Terms

- **Direction**: `RECEIVED` (the person gave money to the user) or `PAID` (the user gave money to
  the person). Exactly these two (domain-model).
- **Amount**: entered in EGP with at most two decimal places; stored as an exact whole number of
  piastres (1 EGP = 100 piastres), never as a binary floating-point value (ADR-009, ADR-013).
- **Delete (transaction)**: the user-facing "Delete transaction" action = one-way archive (P1).
- **Active transaction**: not deleted. Only active transactions count toward any balance or count.
- **Balance**: `total received − total paid` over a person's active transactions
  (domain-model, authoritative). Positive = the user received more than they paid = **the user
  owes the person**; negative = **the person owes the user** (Q1).
- **Confirmed**, **Dependency**, **Waiting**: _(moved to 006 §Terms)_.
- **Held (change)**: a queued transaction change that 005 never sends (FR-018h); it stays pending until 006.

## Clarifications

### Session 2026-12-03 (specify review — user decisions)

- Q1: Option B — correct the balance wording. Positive balance means the user owes the person;
  negative means the person owes the user. Colors stay tied to the numeric sign (positive =
  received family, negative = paid family, zero = neutral). → FR-030, §Copy changes.
- Q2: Option A — Feature 005 integrates real balances, balance filter chips, the Person Details
  record action and history, Occasion Details linked transactions and real Occasions row counts.
  → FR-031.
- P1–P9 approved with clarifications: P3 EGP input with up to two decimals, stored as integer
  piastres, max 10,000,000 EGP (FR-002); P4 atomic queue-table rebuild preserving queued
  operations, ids, ordering, indexes and constraints (FR-025a–g); P5 block discarding an unsynced
  person while unsynced transactions reference it (FR-022); P6 ownership validated, archived
  persons/occasions allowed as references (FR-005); P9 count-neutral copy with the numeric count,
  no dependence on plural rules (FR-028).
- Additional requirements: dependency ordering for person **and** occasion without exhausting
  retries (FR-021–021d); the same discard block for an unsynced occasion, no detach operation
  (FR-022); queue-table migration rollback, data preservation and pending-operation preservation
  tested on a realistic Feature 004 database (FR-025a–g, SC-007); transaction lost-response
  behavior (FR-019a–f).
  _(P5, P6, dependency ordering, discard block and lost-response parts → 006; IDs above as at the
  time of the decision: FR-025a–g there = today's FR-025a–e and FR-025m)_

### Session 2026-12-03 (review round 3 — user decisions)

- R1: keep status order `الكل / عليك / عنده / خالص` for chips and filter sheet; DESIGN.md §27
  updated. → FR-030.
- R2: _(moved to 006 — cascade discard)_.
- R3: "You owe" is never green. Positive balance (`received − paid > 0`, the user owes the person)
  → red (`paid` family); negative (the person owes the user) → green (`received` family); zero →
  neutral. Formula unchanged. DESIGN.md §5, §12, §16, §17, §27 updated. → FR-030, §Copy changes.
- FR-025f approved: _(moved to 007 — newer-schema detection)_.

### Session 2026-12-03 (review round 4 — user decisions)

- Colors confirmed: positive = existing red `paid`, negative = existing green `received`, zero
  neutral; amber `warning` never used for balances; direction colors unchanged. → FR-030.
- R4, R5: _(moved to 007)_.
- Contradictions resolved: version check before migrations, in-flight reset or any write
  (FR-025f); no "rebuild from server" for newer schema (FR-025g); 002 supersession notes added;
  004 discard/recovery rules reconciled (§Reconciliation).
  _(shared bullet — the FR-025f/FR-025g and 004 discard/recovery parts moved to 007/006)_

### Session 2026-12-03 (clarify)

- Unreadable store, one removal path, update-required copy: _(moved to 007)_.
- Cascade discard copy: _(moved to 006)_.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Record a transaction (Priority: P1)

The user records that they received money from, or paid money to, a person: picks the direction,
enters the amount, picks the person, optionally an occasion, sets the date (today by default) and
optionally a note, then saves. It works the same with or without a connection.

**Why this priority**: recording is the product's core journey ("record received transaction",
"record paid transaction"); every other story depends on transactions existing.

**Independent Test**: with at least one person, record a received and a paid transaction online
and offline; both are saved at once, appear in the app, survive an app restart, and each queues
exactly one held change (reaching the server: 006).

**Acceptance Scenarios**:

1. **Given** the user has active persons, **When** they open "Add transaction", **Then** the
   form shows the direction control (`استلمت` / `دفعت`, received selected by default — P8), the
   amount field with the currency label and a direction-specific helper, person, occasion and date
   selectors, an optional note and a primary save action; a close action at the top and no bottom
   navigation (DESIGN.md §26).
2. **Given** the form, **When** the user switches direction, **Then** only the semantic color and
   helper text change (received → green `سيُسجّل المبلغ كمبلغ مستلَم`, paid → red `سيُسجّل المبلغ كمبلغ مدفوع`);
   layout, size and positions stay identical (DESIGN.md §14).
3. **Given** a valid amount and a selected person, **When** the user saves, **Then** the
   transaction is saved on the device immediately, a success message appears, the user returns to
   where they came from, and the transaction is visible everywhere it belongs without a manual
   refresh.
4. **Given** no connection, **When** the user saves, **Then** the outcome is identical to
   scenario 3, and the transaction shows the existing "not synced yet" state until the server
   confirms it.
5. **Given** the amount is empty, zero, negative, has more than two decimal places, or exceeds
   10,000,000 EGP, or no person is selected, **When** the user saves, **Then** a localized inline
   error explains the problem, nothing is saved, and every entered value stays in the form.
6. **Given** the person picker, **Then** it lists only active persons, searchable by name, and
   shows each person's relationship (or phone) as a second line so persons with the same name can
   be told apart (ADR-017).
7. **Given** the occasion picker, **Then** it lists only active occasions and offers "no
   occasion"; the user is never forced to pick one (ADR-011).
8. **Given** the user has no active persons, **When** they open "Add transaction", **Then**
   they are told a person is needed and offered the existing "Add person" flow; no transaction can
   be saved without a person.
9. **Given** Person Details of an active person, **When** the user taps the record-transaction
   action (`سجّل معاملة مع {first name}`, DESIGN.md §28), **Then** the form opens with that person
   pre-selected.
10. **Given** a save is in progress, **When** the user taps save again, **Then** only one
    transaction is created.

---

### User Story 2 - See balances and history derived from transactions (Priority: P1)

Each person's balance and shared history, and each occasion's linked transactions and count,
come only from recorded transactions — never from a stored or typed balance. These are shown on
the existing Persons and Occasions screens (Q2).

**Why this priority**: the balance is why users Add transactions; it is the visible proof that
the ledger is correct.

**Independent Test**: record received 1,000 and paid 400 with one person; the Persons list and
Person Details show 600 with the label `عليك` / `عليك فلوس` ("You owe") in red; the person's
history lists both newest first; the linked occasion lists both and its row shows the count 2.
Delete the 400 → 1,000, same label. Record paid 1,500 more → −500 shown as 500 with `عنده` /
`ليك فلوس` ("Owes you" / "You're owed") in green.

**Acceptance Scenarios**:

1. **Given** a person with active transactions, **Then** their balance = sum of received − sum of
   paid, exact to the piastre, with status positive / negative / settled, identical on the Persons
   list row, the balance filter chips and counts, the filter sheet and Person Details.
2. **Given** a positive balance, **Then** the label says the user owes the person (row `عليك`,
   summary `عليك فلوس`, English "You owe") in the red (`paid`) family; **given** a negative
   balance, **Then** the label says the person owes the user (row `عنده`, summary `ليك فلوس`,
   English "Owes you" / "You're owed") in the green (`received`) family; **given** zero, `خالص` /
   "Settled", neutral — on the row amount and badge, the summary amount and badge, and the chip /
   filter-sheet status dots (FR-030).
3. **Given** Person Details, **Then** the record-transaction action is shown for an active person,
   and the shared history lists that person's active transactions with the canonical transaction
   row, newest first, with a count badge; with none, the existing empty state is shown.
4. **Given** Occasion Details, **Then** its active linked transactions are listed with the same
   canonical row, newest first; the occasion's row on the Occasions list shows the real count in
   count-neutral copy (P9).
5. **Given** a transaction is added, edited or deleted (online or offline), **Then** every balance,
   chip count, history and count that includes it updates without a manual refresh.
6. **Given** a person who was archived, **Then** their past transactions keep showing their name
   wherever transactions are listed (ADR-012), and no record action is offered for them.

---

### User Story 3 - Browse and find transactions (Priority: P2)

The user opens the Transactions tab and sees all their active transactions, newest first, can
search them and narrow them by direction, person or occasion.

**Why this priority**: "browse/filter transactions" is an MVP journey; it becomes valuable once
transactions exist (P1).

**Independent Test**: with transactions for several persons and occasions, the list shows all of
them newest first; searching part of a person's or occasion's name and choosing direction
"received" narrow the list correctly; clearing restores it.

**Acceptance Scenarios**:

1. **Given** the Transactions tab (today a disabled "coming soon" tab), **When** this feature ships,
   **Then** the tab is enabled and shows: header with screen identity, title and the
   record-transaction action; search field with filter action; direction chips (`الكل (n)`,
   `استلمت (n)`, `دفعت (n)`); section header with the sort note; grouped canonical transaction
   rows; bottom navigation (DESIGN.md §29).
2. **Given** the list, **Then** each row shows person name, amount with currency, direction badge
   (`استلمت` green / `دفعت` red) and a metadata line `occasion • date` (occasion omitted when none)
   — one row design everywhere (DESIGN.md §15).
3. **Given** the list, **Then** order is transaction date newest first, then most recently
   recorded first for the same date.
4. **Given** the search field, **When** the user types, **Then** transactions whose person name,
   occasion title or note contains the text are shown, with the existing Arabic-aware
   normalization used by Persons and Occasions search, as they type.
5. **Given** the filter action, **Then** the shared bottom sheet opens with direction, person and
   occasion (DESIGN.md §30), Apply and Clear; chips and sheet stay in sync.
6. **Given** no transactions, **Then** the empty state offers the record action; **given** search or
   filters with no match, **Then** the no-results state offers one action that clears both.

---

### User Story 4 - View, edit and delete a transaction (Priority: P2)

The user opens a transaction to see all its details, corrects any field, or deletes it after a
confirmation. Old transactions are as editable as new ones (ADR-015).

**Why this priority**: "edit/delete transaction" is an MVP journey; mistakes in a ledger must be
correctable.

**Independent Test**: open a transaction, change its amount, direction, person, occasion, date and
note; every balance, history and count reflects the change. Delete it after confirming; it
disappears from lists and balances, offline as well as online, and exactly one delete change is
queued (reaching the server: 006).

**Acceptance Scenarios**:

1. **Given** a transaction row, **When** tapped, **Then** Transaction Details shows the amount with
   currency and direction status, person (with the `الملف` link to Person Details — P7), occasion
   (or "no occasion"), date, note when present, primary `تعديل المعاملة` and destructive-outline
   `حذف المعاملة`; no bottom navigation (DESIGN.md §31).
2. **Given** Edit, **Then** the record form opens pre-filled with an edit title; saving applies only
   the fields the user changed, with the same validation as recording.
3. **Given** a transaction whose person or occasion has since been archived, **When** it is edited,
   **Then** the existing archived link is kept and shown unless the user picks another active one;
   archived persons/occasions are never offered as new choices.
4. **Given** Delete, **Then** the shared confirmation dialog appears; confirming deletes the
   transaction (P1) and returns to the previous list; cancelling changes nothing.
5. **Given** a deleted transaction, **Then** it never appears in any list, search, balance or count,
   and it cannot be reopened or edited (no restore in MVP).
6. _(moved to 006 US5 #13 — sync-state badge and Needs Attention; local badge: FR-023l)_.

---

### User Story 5 - Transactions in the store and its upgrade (Priority: P1)

_(005 part of the former US5; scenarios 1–4, 6, 8–10 moved to 006, 11–12 to 007; #5 split — its
local part stays here, numbering kept)_

**Independent Test**: record, edit and delete transactions offline and online; they are saved
locally with their queued changes, which stay held (never sent) and counted as unsynchronized; a
realistic Feature 004 store upgrades to schema version 2 with every record and queued change
preserved.

**Acceptance Scenarios**:

5. **Given** the user signs out, switches account or their account is deleted, **Then** transactions
   are counted, kept, removed and isolated exactly as persons and occasions are (004 US5, ADR-026);
   no transaction is ever shown under, or sent with, another account.
6. **Given** a device whose local store was created by the current release (Feature 004), **When**
   the updated app opens it, **Then** every person, occasion, queued change, record sync state,
   sync pause reason, deletion record and cached profile is preserved unchanged, queued changes keep
   their order and are sent exactly as before (transaction changes stay held, FR-018h), and
   transactions become available; if the upgrade fails at any point, the store is left exactly as it was and the existing recovery screen appears.
7. **Given** transaction changes are queued, **Then** none is sent, none counts an attempt and
   none becomes "needs attention"; persons and occasions keep syncing exactly as in 004 (FR-018h).

### Edge Cases

- Amount with Arabic-Indic digits or a comma/Arabic decimal separator → accepted and normalized;
  any other characters → inline error.
- Amount `0.001`, `-5`, `0`, empty, `10,000,000.01` → inline error; `0.01` and `10,000,000.00`
  accepted; the stored value is never rounded silently.
- Date in the future → allowed; no date → defaults to today; the date is a calendar date and never
  shifts when the device timezone changes.
- Two transactions with the same person, amount, date and occasion → both allowed; the double-tap
  guard (US1 #10) prevents accidental ones.
- Many transactions per person (hundreds) → balance stays exact; the list stays responsive.
- An occasion archived → its transactions keep the link and show its title (003 SC-004).
- Local storage full when saving or upgrading → the existing "storage full" error; nothing half-saved.
- The selected person was archived from another screen while the form is open → save is refused
  with a localized error and the form keeps its values.
- Language switch → amounts, dates and badges re-render; amounts use Latin digits in both languages
  (existing money format).
- App killed during the store upgrade → next open finds the store either fully upgraded or fully
  as before, never in between.
- Sync-related edge cases _(moved to 006)_; unreadable-store edge case _(moved to 007)_.

## Requirements _(mandatory)_

### Functional Requirements

**Recording and validation**

- **FR-001**: Users MUST be able to record a transaction with direction (`RECEIVED` / `PAID`,
  required, default `RECEIVED`), amount (required), person (required, active, own), occasion
  (optional, active, own), date (required, defaults to today) and note (optional).
- **FR-002**: The amount MUST be entered in EGP with at most two decimal places, be greater than
  0.00 and at most 10,000,000.00 EGP; it MUST be converted to and stored as a whole number of
  piastres (1 to 1,000,000,000) without floating-point arithmetic, and every calculation MUST use
  whole piastres (ADR-009).
- **FR-003**: The note MUST be optional, trimmed, and at most 500 characters (same rule as Persons
  and Occasions notes); an empty note is stored as no note.
- **FR-004**: The same validation rules MUST run on the device before saving. Server enforcement:
  _(moved to 006 FR-004s)_.
- **FR-005**: _(moved to 006 — server ownership check)_. The app-side rule stays: person and
  occasion must be active and own when newly selected (FR-001, data-model §3).
- **FR-006**: Recording MUST never require an occasion (ADR-011) and MUST never create a person or
  occasion implicitly.

**Editing and deleting**

- **FR-007**: Users MUST be able to edit every field of an active transaction at any time; there
  is no time window and no occasion "closed" state (ADR-015). An edit sends only the fields it
  changed, as absolute values (004 field-scoped edits).
- **FR-008**: Archiving a person or an occasion MUST NOT change, hide or block its existing
  transactions; their names/titles keep resolving (ADR-012, 003 FR-022). Archived persons and
  occasions MUST NOT be offered as new choices.
- **FR-009**: Users MUST be able to delete a transaction after an explicit confirmation. Delete is
  a one-way archive (P1): the transaction leaves every list, search, balance and count, cannot be
  edited or restored, and is never physically removed except by account deletion.
- **FR-010**: No audit trail beyond created/updated times is kept (ADR-014).

**Balances, histories and counts**

- **FR-011**: A person's balance MUST be computed only from that person's active transactions as
  `total received − total paid` (domain-model), in whole piastres; it MUST never be stored,
  synchronized, cached as an editable value, or typed by the user (ADR-008).
- **FR-012**: Transactions of an archived person MUST still count in that person's balance;
  deleted transactions MUST NOT count anywhere.
- **FR-013**: Balance status MUST be positive (> 0), negative (< 0) or settled (= 0), and the
  Persons list row, balance filter chips and their counts, the filter sheet and Person Details
  MUST always agree for the same person.
- **FR-014**: The calculation MUST be deterministic and covered by automated tests for direction
  semantics, sign, zero, the maximum amount, large totals and deleted/archived cases
  (Constitution VII).

**Browsing**

- **FR-015**: The Transactions tab MUST be enabled and list active transactions newest first by
  transaction date, ties by most recently recorded.
- **FR-016**: Users MUST be able to search by person name, occasion title and note, and filter by
  direction, person and occasion; chips and filter sheet stay synchronized; clearing restores the
  full list.
- **FR-017**: Lists MUST show only real stored transactions — no sample or placeholder rows
  (002/003 precedent).

**Offline-first integration (004)**

- **FR-018**: Transactions MUST be stored in the existing per-account on-device store and their
  changes queued in the existing outbox; no second local database, queue or synchronization
  mechanism may be introduced. Synchronization: _(moved to 006 FR-018s)_.
- **FR-018h — Hold rule (until 006)**: a queued transaction change MUST NOT be sent, MUST NOT count
  as an attempt, MUST NOT enter retry back-off and MUST NOT become "needs attention"; it stays
  pending. Persons and occasions keep syncing exactly as in 004, the full pull keeps reading only
  persons and occasions, and no request for transactions is made. 006 replaces this rule with the
  dependency rule (006 FR-021–FR-021d).
- **FR-019**: Every transaction create, edit and delete MUST be saved on the device in one atomic
  step together with its queued change; a crash at any point leaves either both or neither.

- **FR-019a–FR-024**: _(moved to 006 — duplicate-safe sync, conflicts, dependency rule, cascade
  discard, sync indicator, Needs Attention, first-time setup and refresh)_.
- **FR-023l — Local counts and badge**: transaction changes, including held ones, MUST count in the
  existing unsynchronized-change counts (sign-out, account switch, deletion) and show the existing
  per-record "not synced yet" badge, exactly as persons and occasions do. The existing 004 sync
  indicator also shows held changes as pending, indefinitely while 005 runs alone; this is
  acceptable only because 005 is never shipped alone (released together with 006, which sends them).

_Upgrade of an existing on-device store (P4)_

- **FR-025**: Opening an on-device store created by Feature 004 or 007 (schema version 1) MUST upgrade it in one atomic step
  that adds transaction storage and makes the queue accept transaction changes.
- **FR-025a — Queue preserved exactly**: the queue-table rebuild MUST preserve every queued change
  with all its values (change id, record type, record id, kind, payload, state, attempts, next
  attempt time, last error, creation time) and its position number unchanged; the order of queued
  changes MUST be identical before and after.
- **FR-025b — Numbering never reused**: after the rebuild, new queued changes MUST receive position
  numbers greater than any ever issued before the upgrade, including numbers of changes already
  confirmed and removed.
- **FR-025c — Structure preserved**: the rebuilt queue MUST keep every rule of the old one (unique
  change id, allowed kinds and states, required fields, defaults) and its lookup index, with the
  allowed record types extended by exactly `transaction`; nothing else in the store (persons,
  occasions, store metadata incl. owner, setup time, sync pause reason, deletion request and secret,
  cached profile, sync log) changes.
- **FR-025d — Rollback**: if any part of the upgrade fails — including a verification that the
  rebuilt queue has the same number of changes with identical values as the old one — the whole
  upgrade MUST be undone, leaving the store byte-for-byte equivalent in content to before (same
  schema version, same queue, same records), and the existing recovery screen ("upgrade failed")
  appears; the upgrade is retried on the next open. Unsynchronized changes are never lost or sent
  twice because of an upgrade.
- **FR-025e — Crash safety**: a process kill or power loss during the upgrade MUST leave the store
  either fully upgraded or fully as before.
- **FR-025f–FR-025l**: _(moved to 007 — newer-schema detection, update-required and unreadable states, file-level removal, unguarded older builds)_. The upgrade runs only after 007's detection proves the version supported.
- **FR-025m — Tests**: the upgrade MUST be tested against a realistic Feature 004 store produced by
  the Feature 004 schema and code (WAL-mode file; persons and occasions active/archived, synced,
  pending and blocked; queued creates, field-scoped edits and archives in every state — pending,
  in progress, blocked with each error category — with gaps in position numbers from confirmed
  changes; a paused store; a deletion-pending store; sync log; cached profile), asserting
  FR-025a–e, a forced failure mid-upgrade (rollback), a kill-simulated interruption, and that the
  sync process afterwards sends the preserved changes in the original order exactly once. No real
  user or test-account device store is used as a fixture.
- **FR-026**: Account isolation, sign-out (keep / remove), account switching, account deletion and
  removal of inactive data MUST cover transactions with no change in behavior (004 US5, ADR-025,
  ADR-026). Server account deletion: _(moved to 006 FR-026s)_.

**Presentation**

- **FR-027**: All transaction screens MUST use the shared design system: one canonical amount
  input (DESIGN.md §14) and one canonical transaction row (§15) — each built once and reused on
  every screen (Transactions list, Person Details history, Occasion Details list) — plus the
  existing header, selectors, date picker, notes field, bottom sheet, segmented control, chips,
  dialog, toast, empty state and sync badge. No duplicate component.
- **FR-028**: All user-facing text MUST be localized in Arabic and English with RTL/LTR layout;
  the Arabic currency label is `ج.م` (never `EGP` in Arabic UI); amounts use the existing money
  format; dates use the existing formatted date (`12 يوليو 2025` / `12 July 2025`), not relative
  dates (003 precedent, P7). Every count (chips, history badge, Occasions row; sync messages: 006)
  MUST use count-neutral copy with the numeric count (e.g. `المعاملات: 3`, `{{label}} ({{n}})`) and
  MUST NOT depend on plural-rule selection (P9).
- **FR-029**: All screens MUST work in light, dark and system themes using semantic tokens only.
- **FR-030 — Balance wording and color (Q1, R1, R3)**: with the formula unchanged
  (`received − paid`), positive balance MUST read as "the user owes the person" and use the red
  (`paid`) family; negative MUST read as "the person owes the user" and use the green (`received`)
  family; zero reads settled, neutral. Exact copy in §Copy changes. This applies identically to the
  Persons list row amount and badge, the balance filter chips, the filter sheet segments and their
  status dots, and the Person Details summary amount and badge. Chips and segments are in status
  order `الكل / عليك / عنده / خالص` ("All / You owe / Owes you / Settled"). "You owe" MUST never
  appear in green. Only the existing `paid` (red), `received` (green) and neutral tokens are used;
  the amber `warning` tone MUST NOT be used for any balance (it stays reserved for sync state,
  DESIGN.md §43). Transaction direction colors are separate and unchanged (`استلمت` green,
  `دفعت` red). Status MUST never be conveyed by color or position alone.
- **FR-031 — Persons/Occasions integration (Q2)**: Feature 005 MUST make real: Persons list
  balances and status badges; balance filter chips, their counts and the filter sheet; Person
  Details balance summary, record-transaction action (active persons only) and shared transaction
  history with count; Occasion Details linked transactions list; Occasions list row counts. These
  replace the reserved empty/zero integration points; Persons and Occasions behavior is otherwise
  unchanged.

### Copy and color changes (Q1, R1, R3)

| Status (formula sign) | Meaning          | Key                               | Current ar → new ar      | Current en → new en   | Current color → new color         |
| --------------------- | ---------------- | --------------------------------- | ------------------------ | --------------------- | --------------------------------- |
| positive (> 0)        | user owes person | `common:balance.row.positive`     | `عنده` → `عليك`          | Owes you → You owe    | received (green) → **paid (red)** |
| negative (< 0)        | person owes user | `common:balance.row.negative`     | `عليك` → `عنده`          | You owe → Owes you    | paid (red) → **received (green)** |
| positive (> 0)        | user owes person | `common:balance.summary.positive` | `ليك فلوس` → `عليك فلوس` | You're owed → You owe | received → **paid**               |
| negative (< 0)        | person owes user | `common:balance.summary.negative` | `عليك فلوس` → `ليك فلوس` | You owe → You're owed | paid → **received**               |
| settled (= 0)         | nothing owed     | `…row/summary.settled`            | `خالص` unchanged         | Settled unchanged     | neutral / `textMuted` unchanged   |

Chip / segment order stays by status (`all, positive, negative, settled`), so it now reads
`الكل / عليك / عنده / خالص` (R1); no reordering in code is needed.

**Applied in this revision (2026-12-03)** — `files/design/DESIGN.md`: §5 Financial semantics
(direction colors vs balance-status colors split; `warning` stays sync-only), §12 Badge variants
(tone mapping), §16 PersonRow amount color + badge semantics, §17 Balance Summary amount color +
status labels, §27 filter sheet segments/dots and chip order.

**To change at implementation time** (approved behavior, files not edited by this spec):

- `src/i18n/locales/{ar,en}/common.json` — `balance.row.*`, `balance.summary.*` (table above).
- `src/design-system/PersonRow.tsx` lines 18–26 and `src/design-system/BalanceSummary.tsx` lines
  26–34 — status → tone/color maps (positive → `paid`, negative → `received`).
- `src/app/(app)/(tabs)/persons.tsx` lines 54–61 — segment status dots (positive → `paid`, negative
  → `received`); `FILTERS` order (line 23) unchanged.
- `tests/unit/lib/balance.test.ts` — unaffected (formula and status names unchanged).

**002 historical docs — supersession notes applied 2026-12-03** (historical text untouched; each
note points to FR-030): `specs/002-persons/data-model.md` (status table), `research.md` (R10),
`spec.md` (after FR-024, covering FR-023/024), `plan.md` (D1 marked resolved), `tasks.md` (T015),
`contracts/ui-screens.md` (chips and filter sheet), `quickstart.md` (#2 chip order).
`checklists/design-review.md` is dated review evidence and is left as is.

`specs/domain-model.md`: no conflict (formula and sign meaning unchanged); the approved mapping is
recorded in §Arabic UI wording.

**Approved copy — update-required / unreadable-store removal**: _(moved to 007 §Copy)_.

**Approved copy — cascade discard**: _(moved to 006 §Copy)_.

### Key Entities

- **Transaction**: one money movement between the user and one person. Attributes: direction,
  amount (whole piastres, 1 to 1,000,000,000), transaction date (calendar date), optional note,
  optional occasion, active/deleted status, created and last-updated times, plus the
  synchronization metadata every offline-first record carries (server version, last change id,
  local sync state, last confirmed server copy). Owned by exactly one user; references exactly one
  own person; references at most one own occasion; references may point to archived records.
- **Person** (existing, 002): counterparty; archived, never deleted; its balance is derived from
  its active transactions.
- **Occasion** (existing, 003): optional context; archived, never deleted; its linked count/list is
  derived from its active transactions.
- **Queued change** (existing, 004): one per create/edit/delete, now also for transactions; held until 006 (FR-018h).
- **Profile** (existing): carries the single currency (EGP).

## Decisions (approved 2026-12-03)

| #   | Decision                      | Approved                                                                                                                              |
| --- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | Balance wording               | Positive = user owes person; negative = person owes user (FR-030, §Copy changes)                                                      |
| R1  | Chip/segment order            | Status order `الكل / عليك / عنده / خالص`; DESIGN.md §27 updated                                                                       |
| R3  | Balance colors                | Positive (user owes) red `paid`; negative (person owes) green `received`; zero neutral; DESIGN.md §5/§12/§16/§17/§27 updated (FR-030) |
| Q2  | Persons/Occasions integration | All reserved integration points made real in 005 (FR-031)                                                                             |
| P1  | "Delete transaction"          | One-way archive; excluded from balances/counts; no restore; no physical delete                                                        |
| P3  | Amount                        | EGP input, ≤ 2 decimals, stored as integer piastres, > 0, ≤ 10,000,000 EGP (FR-002)                                                   |
| P4  | Local store upgrade           | Atomic queue-table rebuild preserving queued changes, ids, order, numbering, indexes and constraints (FR-025–025e, FR-025m)           |
| P7  | Export extras                 | Not built: share action, "this month" chip, relative dates, footer quote, "registration date" wording. Built: `الملف` person link     |
| P8  | Default direction             | `استلمت` (received)                                                                                                                   |
| P9  | Counts                        | Count-neutral copy with numeric count; no plural-rule dependence (FR-028)                                                             |
| —   | R2, P2, P5, P6                | _(moved to 006)_                                                                                                                      |
| —   | FR-025f, R4, R5               | _(moved to 007)_                                                                                                                      |

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A user records a transaction for an existing person (open form → amount → person →
  save) in under 20 seconds, online or offline.
- **SC-002**: _(moved to 006)_.
- **SC-003**: For every person, the shown balance equals received − paid over active transactions
  in 100% of automated test cases, including 0, negative, the maximum amount, 10,000 transactions
  at the maximum amount and deleted/archived cases, with no rounding difference.
- **SC-004**: With 2,000 transactions, the Transactions list opens and search results update while
  typing within 1 s on the reference phone, and the Persons list (≈ 430 persons) keeps the 004
  SC-002 target with real balances.
- **SC-005**: In two-account local isolation tests, 0 of the other account's transactions are
  visible or editable on the device. (Server isolation: 006 SC-005s.)
- **SC-006**: _(moved to 006)_.
- **SC-007**: Upgrading the realistic Feature 004 fixture store preserves 100% of its records,
  metadata and queued changes with identical values and order; a forced mid-upgrade failure and a
  simulated kill each leave the store unchanged; afterwards the preserved person and occasion
  changes are each sent exactly once in original order (transaction changes stay held, FR-018h).
- **SC-008**: Every transaction screen and every changed Persons/Occasions screen passes the
  DESIGN.md §54 checklist in Arabic (RTL) and English (LTR), light and dark, with zero hardcoded
  user-facing strings.
- **SC-009**: After a failed save, 100% of entered values remain and the save can be retried
  without retyping.
- **SC-010**: (a) **normal deletion** — deleting a transaction (confirmed or not) archives it,
  removes it from every list/balance/count, queues exactly one delete change; no record is
  physically removed. Reaching the server: 006 SC-010(a-server); (b) cascade discard: _(moved to 006)_.
- **SC-011**, **SC-012**: _(moved to 007)_.
- **SC-014**: With transaction changes queued, 0 requests concern transactions and 0 attempts are
  counted for them, while persons and occasions sync as in 004 (FR-018h).

## Reconciliation with earlier features (2026-12-03)

Spec 005 is the current authority for the rules below; the earlier documents keep their text as
history and carry an explicit note pointing here.

| Earlier rule                                                                                                                                                      | Status                                                                                             | Note added in                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 002 FR-023/FR-024, data-model status table, research R10, plan D1, tasks T015, ui-screens chips/sheet, quickstart #2 — balance label/color pairing and chip order | Superseded by FR-030 (Q1, R1, R3)                                                                  | each listed 002 file                    |
| DESIGN.md §5, §12, §16, §17, §27 — balance colors, labels, chip order                                                                                             | Updated in place (visual source of truth)                                                          | DESIGN.md                               |
| `specs/domain-model.md` §Arabic UI wording — "wording is presentation"                                                                                            | Unchanged; approved mapping recorded                                                               | domain-model.md                         |
| 004 FR-016, 004 research R6 / data-model §6                                                                                                                       | _(moved to 006 §Reconciliation)_                                                                   | 004 spec.md, research.md, data-model.md |
| 004 data-model §5 — "never drop/recreate `outbox`"                                                                                                                | Amended by FR-025–025e (one controlled atomic rebuild); version check before any step: 007 FR-025f | 004 data-model.md §5                    |
| 004 FR-027a, FR-031, FR-032                                                                                                                                       | _(moved to 007 §Reconciliation)_                                                                   | 004 spec.md                             |

## Remaining questions (genuine ambiguities for review)

None. Split decided 2026-12-03 (007 → 005 → 006).

## Assumptions

- Persons, Occasions, Authentication and Offline-First are reused unchanged in behavior; the only
  touches on them are FR-031 integration points, the balance wording and color swap (FR-030),
  count-neutral Occasions copy (P9), the hold rule (FR-018h) and enabling the Transactions tab.
  Discard rules and the dependency rule: 006; newer-schema guard: 007.
- One currency per profile (EGP, ADR-013); no currency field on transactions; multi-currency out
  of scope.
- The full refresh from the server stays acceptable: 004 recorded a ceiling of about 2,000 rows
  per account before incremental refresh is needed; transactions grow faster than persons, so the
  plan must measure it (SC-004) rather than assume it.
- Single active device per account (004 D1); foreground-only sync (004 Q5).
- App downgrade and unguarded older builds: _(moved to 007 FR-025j)_.
- Requires 007 (schema detection, `SCHEMA_VERSION`, file-level removal) to be complete first.
- 005 is never released alone: released together with 006 (internal milestone otherwise).
- The Home/Dashboard (recent transactions, totals), Settings, export/share, attachments, reminders
  and multi-currency are out of scope.
- Exports `add_transaction`, `edit_transaction`, `transactions_list_canonical` and
  `transaction_details` are the visual reference; typed tokens win where they differ; extras follow
  P7.
- No dependency is installed, no server change is applied, no migration is run and no device
  operation is performed during specification and planning.
