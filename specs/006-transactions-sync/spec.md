# Feature Specification: Transactions Sync

**Feature Branch**: `feature/006-transactions-sync` (not created — branch creation needs an explicit user request, Constitution X)

**Created**: 2026-12-03

**Status**: Draft (new) — split from 005. Decisions P2, R2, P5, P6 were approved 2026-12-03 within 005, carried over by the user (2026-12-03); the spec as a whole stays Draft until the user approves it in full. Implementation not authorized.

**Input**: User decision 2026-12-03: split Feature 005 (Transactions) into three features delivered in the order 007 → 005 → 006; this feature takes transaction synchronization.

## Context

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

Feature 005 stores transactions in the per-account store and queues their changes in the existing
outbox, but holds them (005 FR-018h) — nothing about transactions reaches the server. This feature
synchronizes them inside the same offline-first model: server table, duplicate-safe sync, the
dependency rule that replaces 005's hold rule, cascade discard and Needs Attention.

Constitution IX and ADR-022 require that
synchronizing a new entity be approved in its own spec — **this spec is that approval** for
transactions, and for nothing else (P2, approved 2026-12-03 within 005, carried over by the user).

**Release**: 005 and 006 release together (005 alone is an internal milestone). 007 is released
before both.

A decision deferred by an earlier feature is resolved here:
- **004 research R6 / data-model §6 — cross-record ordering**: resolved by FR-021–FR-021d.

The lost-response gap first recorded under ADR-004 was closed for Persons and Occasions by
ADR-022. Transactions use the same mechanism (FR-019a–FR-019f); the known "false conflict after a
lost response" (004 §Limitations) applies to transactions and is specified in FR-019f.

### Terms

- **Confirmed (record)**: the server has acknowledged the record's creation; it has a server
  version on this device.
- **Dependency**: the person a transaction references, and its occasion if it has one.
- **Waiting (change)**: a queued transaction change that is held back because a dependency is not
  yet confirmed. Waiting is a kind of pending, not an attempt and not a failure.
- Transaction, Direction, Amount, Delete, Active, Balance: as defined in [005 spec §Terms](../005-transactions/spec.md).

## Clarifications

### Session 2026-12-03 (from 005 — user decisions)

- P1–P9 approved with clarifications: P3 EGP input with up to two decimals, stored as integer
  piastres, max 10,000,000 EGP (FR-002); P4 atomic queue-table rebuild preserving queued
  operations, ids, ordering, indexes and constraints (FR-025a–g); P5 block discarding an unsynced
  person while unsynced transactions reference it (FR-022); P6 ownership validated, archived
  persons/occasions allowed as references (FR-005); P9 count-neutral copy with the numeric count,
  no dependence on plural rules (FR-028).
  *(shared bullet — P5 and P6 belong here; P3, P4, P9 to 005)*
- Additional requirements: dependency ordering for person **and** occasion without exhausting
  retries (FR-021–021d); the same discard block for an unsynced occasion, no detach operation
  (FR-022); queue-table migration rollback, data preservation and pending-operation preservation
  tested on a realistic Feature 004 database (FR-025a–g, SC-007); transaction lost-response
  behavior (FR-019a–f).
  *(shared bullet — the queue-table migration belongs to 005)*
- R2: an explicit **cascade discard** escape is approved for the dead-end case, for persons and
  occasions alike: explicit confirmation naming the transactions and queued changes that will be
  permanently discarded; one atomic local operation; failure preserves everything; never touches a
  transaction the server has confirmed or any unrelated record; exact eligibility specified;
  tested separately from normal transaction deletion, which stays archive-only (P1). → FR-022–022f,
  SC-010.
- Q: Approve the exact ar/en copy for cascade discard of a never-synced person/occasion and for the
  refusal and failure messages? → A: Approved with a rewritten `cascade.body` (ar/en, below) and
  `نهائيًا` as the only Arabic spelling in all approved copy; one confirmation, distinct from the
  normal discard dialog, Cancel default; refusal shows only `status.close`; `cascade.changed` /
  `cascade.failed` as drafted; discard without dependents keeps `discard.*`; no server-confirmed
  transaction is ever deleted. → §Copy, FR-022c.

## User Scenarios & Testing *(mandatory)*

### User Story 5 - Transactions follow every offline-first guarantee (Priority: P1)

Everything 004 guarantees for persons and occasions holds for transactions: saved on the device
first, synchronized automatically in the foreground, exactly one server effect per change,
conflicts surfaced to the user, account isolation, sign-out and deletion rules unchanged.

**Why this priority**: a ledger that silently loses or duplicates money records is worse than no
ledger; 004's guarantees are non-negotiable invariants.

**Independent Test**: offline, add a person and an occasion, record two transactions for the
person (one linked to the new occasion), edit one and delete another; go online; the server ends
with exactly the same data as the device, in a valid order, with no duplicates and nothing
rejected.

**Acceptance Scenarios**:

1. **Given** offline, **When** the user creates a person (and optionally an occasion) and then
   records a transaction referencing them, **Then** on reconnect the person and occasion reach the
   server before the transaction and all arrive exactly once; the transaction is never sent while a
   dependency is unconfirmed.
2. **Given** a dependency's creation is not yet confirmed — waiting after network or server
   failures, or needing attention — **Then** the transaction's changes wait behind it, shown as
   pending (not as an error), use none of their retry attempts, and are sent after the dependency
   is confirmed; every unrelated queued change keeps syncing.
3. **Given** the server saved a transaction create, edit or delete but the answer was lost, **When**
   the change is retried, **Then** the server has exactly one effect (no duplicate transaction, no
   double edit, no double delete) and the device adopts the server's copy.
4. **Given** a transaction changed on the server after this device's last confirmed copy (single
   active device policy, 004 D1), **When** this device sends an edit or delete, **Then** it is not
   applied and the user resolves it with the existing Keep mine / Use saved version choices.
5. **Given** the user signs out, switches account or their account is deleted, **Then** transactions
   are counted, kept, removed and isolated exactly as persons and occasions are (004 US5, ADR-026);
   no transaction is ever shown under, or sent with, another account.
6. **Given** first-time setup on a device, **Then** transactions are fetched together with persons
   and occasions in the same all-or-nothing step, and the app never shows partial data.
7. *(moved to 005 — store upgrade)*
8. **Given** the user discards the never-confirmed creation of a person or occasion (Needs
   Attention → discard) and never-confirmed transactions depend on it, **Then** a distinct
   destructive confirmation states how many local transactions and queued changes will be
   permanently discarded and never sent; confirming removes the person/occasion and exactly those
   transactions in one step; cancelling changes nothing (FR-022b–d).
9. **Given** a dependent transaction the server has already confirmed (it now points at the
   unconfirmed person/occasion through a queued edit), **When** the user tries to discard that
   person/occasion, **Then** the discard is refused with an explanation; nothing changes (FR-022e).
10. **Given** the cascade discard fails part-way (e.g. storage error), **Then** every record and
    queued change is exactly as before and an error is shown (FR-022d).
11.–12. *(moved to 007 — newer-schema store)*
13. **Given** a transaction whose change is waiting to sync, needs attention or was rejected,
    **Then** its details show the existing sync-state badge and, when it needs attention, it
    appears in the existing Needs Attention screen with the same choices as persons and occasions
    (was 005 US4 #6).
14. **Given** 005's held transaction changes (005 FR-018h), **When** this feature is installed,
    **Then** they are sent under the dependency rule (FR-021–021d) in their original order, each
    reaching the server exactly once.

### Edge Cases

- A person archived while one of their transactions is still waiting to sync → the transaction
  still syncs and keeps its person (FR-005, FR-008).
- An edit changes a confirmed transaction's person to a person created offline → that edit waits
  for the new person's confirmation (FR-021a).
- A dependency's creation needs attention for a long time → its transactions stay pending
  indefinitely, never blocked by the wait itself; the sync indicator shows pending changes.
- The device clock is wrong → ordering of changes still follows the order they were made (004).
- Server rejects a transaction as invalid (should be rare) → it appears in Needs Attention with
  the existing actions; never silently dropped.

## Requirements *(mandatory)*

### Functional Requirements

*Server and synchronization (moved from 005; IDs kept)*

- **FR-004s — Server enforcement** (server half of 005 FR-004): the validation rules of 005
  FR-001–FR-003 MUST be enforced again by the server; the server is the final authority.
- **FR-005**: Every transaction MUST belong to exactly one user, and its person and occasion MUST
  belong to that same user; the server MUST reject a reference to another user's (or a
  non-existent) person or occasion, independent of the app (Constitution IV). The server MUST NOT
  reject a reference because the person or occasion is archived (P6) — archive status is enforced
  only in the app's choice lists.
- **FR-018s — Synchronization** (sync half of 005 FR-018): transactions MUST be synchronized by
  the existing queue and sync process; no second local database, queue or synchronization mechanism
  may be introduced. This feature replaces 005's hold rule (005 FR-018h) with the dependency rule
  (FR-021–FR-021d).
*Duplicate-safe synchronization and lost responses (ADR-022 mechanism, applied to transactions)*

- **FR-019a — Identity**: a transaction's id MUST be generated on the device at creation and used
  as the server id; every queued change MUST carry its own unique change id.
- **FR-019b — Server bookkeeping**: the server transaction record MUST carry a server-owned version
  that the server increments on every change (the app can never set it) and the id of the last
  change applied (`last_op_id`), written by every create, edit and delete.
- **FR-019c — Create retry**: if a create is retried after a lost answer and the server reports the
  id already exists, the app MUST read that record: visible to this account → the create is
  confirmed (one transaction, not two); not visible → the change needs attention (id collision,
  never re-created under another id).
- **FR-019d — Edit/delete retry**: edits and deletes MUST apply only if the server version still
  equals the version this device last confirmed and the transaction is not deleted. When nothing
  is applied, the app MUST read the record: `last_op_id` equals this change → confirmed (the lost
  answer had already landed; no second effect); deleted on the server → a delete is confirmed, an
  edit needs attention ("deleted elsewhere"); version moved on → conflict (FR-020); missing → needs
  attention.
- **FR-019e — Absolute values only**: queued changes MUST carry absolute field values (e.g. the new
  amount), never increments, and never any balance, so re-applying a change can never change money
  twice.
- **FR-019f — Known false conflict**: if this device's edit landed but its answer was lost and the
  transaction was then changed elsewhere, the retry MUST surface a conflict (the own `last_op_id`
  was overwritten). Keep mine re-applies the same fields as absolute values; no data is lost and no
  amount is doubled. This is accepted as a documented limitation, as in 004.

*Conflicts, ordering and dependencies*

- **FR-020**: A transaction edit or delete based on an outdated server version MUST NOT overwrite
  the newer server version; it is surfaced with the existing Keep mine / Use saved version choices
  (004 D1); both re-read the server version first. A delete conflict re-sends the delete.
- **FR-021 — Dependency rule**: a transaction create MUST NOT be sent until its person is confirmed
  and, if it has an occasion, until that occasion is confirmed.
- **FR-021a**: an edit (including Keep mine) that sets a transaction's person or occasion MUST NOT
  be sent until the newly referenced record is confirmed. Edits that do not change the references,
  and deletes, have no dependency beyond the transaction's own earlier changes.
- **FR-021b — Waiting is not failing**: while a change waits for a dependency it MUST stay pending,
  MUST NOT be sent, MUST NOT count as an attempt, MUST NOT enter retry back-off and MUST NOT become
  "needs attention" through waiting, however long the dependency takes (including a dependency that
  itself needs attention).
- **FR-021c — Independence**: a waiting change MUST hold back only later changes of the same
  transaction; every other queued change (other transactions, persons, occasions) MUST keep syncing
  in its own order.
- **FR-021d — Defensive server answer**: if the server nevertheless rejects a transaction change
  because a referenced person or occasion does not exist for this account, the change MUST NOT be
  retried as an ordinary server error until it is blocked: if a dependency is still unconfirmed on
  the device it returns to waiting with no attempt counted; otherwise it needs attention with a
  specific reason ("linked person/occasion not found"), keeping all its data.
*Discarding an unconfirmed person or occasion (R2) — applies identically to persons and occasions*

- **FR-022 — Scope**: the rules below apply only to the existing Needs Attention "discard" of a
  person's or occasion's **never-confirmed creation** (its creation change is blocked; 004 FR-016).
  Discarding pending edits of a person/occasion the server has confirmed is unchanged (004), because
  that record exists on the server and no transaction can be orphaned. Normal transaction deletion
  is unaffected and stays archive-only (P1, FR-009).
- **FR-022a — Dependents**: the dependents of a person/occasion X are all transactions on this
  device whose current local value references X, or whose queued changes contain a reference to X
  (in any field value of a create or edit), whether active or deleted.
- **FR-022b — Eligibility**: X is evaluated at the moment the user confirms, not when the dialog
  opened:
  1. X has no server version and its creation change is blocked → discard is offered (existing
     rule); otherwise nothing in this section applies.
  2. No dependents → existing discard, existing single confirmation (004).
  3. Dependents exist and **every** dependent has never been confirmed by the server (no server
     version) → **cascade discard** is offered (FR-022c).
  4. Any dependent has been confirmed by the server → discard is refused (FR-022e).
  If eligibility changed between opening the dialog and confirming, nothing is changed and the user
  sees the new situation.
- **FR-022c — Confirmation**: cascade discard MUST use one destructive confirmation, distinct from
  the normal discard dialog, that states, with the numeric count in count-neutral copy, that X, the
  dependent local transactions and all their queued changes will be **permanently deleted, never
  sent to the server, and cannot be recovered**; the destructive action is explicitly labelled;
  cancel is the default and changes nothing. Exact copy: §Copy.
- **FR-022d — Atomicity**: on confirmation, X's record and queued changes and every dependent's
  record and queued changes MUST be removed in one atomic local operation. On any failure nothing
  is removed — all records and queued changes stay exactly as before — and a localized error is
  shown; the user may try again.
- **FR-022e — Never touch confirmed or unrelated data**: cascade discard MUST NOT remove or change a
  transaction the server has confirmed, or any record or queued change that is not X or a dependent
  of X (other persons, occasions, transactions; the other reference of a dependent — e.g. its
  person when X is its occasion — is untouched). When a confirmed transaction depends on X (through
  a queued edit that re-points it), discard is refused with an explanation telling the user to edit
  that transaction to another person/occasion first; nothing changes.
- **FR-022f — Order and bookkeeping**: after a cascade discard the remaining queued changes keep
  their order and numbering; balances, histories, counts, the sync indicator and unsynchronized
  counts update immediately; the sync log records the discard outcome without any field values
  (004 FR-036). No transaction is ever re-pointed or detached automatically.

*Store, setup and accounts*

- **FR-023**: Transactions MUST appear in the existing sync indicator, unsynchronized-change counts
  (sign-out, account switch, deletion), Needs Attention screen and per-record sync badge exactly as
  persons and occasions do; waiting changes count as pending. Local unsynchronized counts and the
  per-record badge already work in 005 (005 FR-023l); this requirement adds the sync indicator and
  Needs Attention.
- **FR-024**: Transactions MUST be included in first-time setup (all-or-nothing) and in every
  refresh from the server, under the same rule: a local record with unsynchronized changes is never
  overwritten by a refresh.
- **FR-026s — Server account deletion** (server half of 005 FR-026): server account deletion MUST
  remove the user's transactions with the rest of their data (ADR-016) without the person/occasion
  references preventing that deletion.

### Copy (approved in 005 clarify 2026-12-03)

**Approved copy — cascade discard (clarify 2026-12-03; namespace `sync`, exact text)**

| Key | Arabic | English |
|---|---|---|
| `cascade.titlePerson` | حذف هذا الشخص ومعاملاته؟ | Delete this person and their transactions? |
| `cascade.titleOccasion` | حذف هذه المناسبة ومعاملاتها؟ | Delete this occasion and its transactions? |
| `cascade.body` | لم يُحفظ هذا السجل على الخادم أبدًا. سيُحذف معه نهائيًا من هذا الجهاز عدد {{n}} من المعاملات التي لم تُزامن، بما فيها جميع تغييراتها. لن تُرسل هذه المعاملات إلى الخادم أبدًا، ولا يمكن استعادتها. | Unsynced transactions to be permanently deleted from this device: {{n}}. All changes associated with them will be deleted too. These transactions will never be sent to the server and cannot be recovered. |
| `cascade.confirm` | احذف الكل نهائيًا | Delete all for good |
| `cascade.cancel` | إلغاء | Cancel |
| `cascade.refused` | لا يمكن حذف هذا السجل: معاملات محفوظة على الخادم مرتبطة به عبر تعديلات لم تُزامن: {{n}}. عدّل هذه المعاملات واختر شخصاً أو مناسبة أخرى أولاً. | This record can't be deleted: transactions saved on the server are linked to it by unsynced edits: {{n}}. Edit those transactions and choose another person or occasion first. |
| `cascade.changed` | تغيّرت حالة هذا السجل. راجع الخيارات مجدداً. | This record's status changed. Review the options again. |
| `cascade.failed` | تعذّر الحذف. لم يتغير شيء. | Couldn't delete. Nothing was changed. |

Flow rules: one confirmation, distinct from the normal `discard.*` dialog; **Cancel is the
default**; `cascade.refused` is an information dialog with only `status.close`; `cascade.changed`
is shown when eligibility changed before confirming (FR-022b) and `cascade.failed` when the atomic
step fails (FR-022d), both with nothing changed; discard without dependents keeps the existing
`discard.*` copy. `{{n}}` is the numeric count (count-neutral, no plural rules — FR-028). Arabic
spelling: `نهائيًا` in every approved text.

### Key Entities

- **Transaction** (005) gains server bookkeeping: server version, last change id (`last_op_id`),
  last confirmed server copy, sync state.
- **Queued change** (existing, 004): one per create/edit/delete, now also for transactions; a
  transaction change may be *waiting* on its dependencies (FR-021).

## Decisions (approved 2026-12-03 within 005, carried over by the user)

| # | Decision | Approved |
|---|---|---|
| R2 | Dead-end discard | Explicit cascade discard of never-confirmed dependents, atomic, never confirmed/unrelated data, persons and occasions alike (FR-022–022f) |
| P2 | Synchronizing transactions | Approved in exactly 004's scope; governance text (product.md, ADR) drafted at plan time, applied as a separate step |
| P5 | Discard of unsynced person | No silent orphaning; refined by R2: cascade discard with explicit confirmation when every dependent is never-confirmed, refused otherwise; occasions alike; no detach (FR-022–022f) |
| P6 | Server reference check | Ownership validated; archived persons/occasions allowed (FR-005) |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-002**: After any sequence of offline creates, edits and deletes across persons, occasions
  and transactions (including transactions on persons/occasions created in the same offline
  session), reconnecting yields server data identical to the device's, with 0 duplicates, 0 lost
  changes, 0 rejections caused by ordering and 0 retry attempts spent on waiting.
- **SC-005s**: In two-account isolation tests against the server (RLS), 0 of the other account's
  transactions are visible, creatable, editable or deletable, and 0 transactions can reference
  another account's person or occasion. (Local isolation: 005 SC-005.)
- **SC-006**: Every lost-response case (create, edit, delete) produces exactly one server effect;
  the false-conflict case produces a conflict prompt and, after Keep mine, the intended values with
  no doubled amount.
- **SC-010**: (a-server) a transaction deleted on the device (005 SC-010(a)) reaches the server as
  an archived row exactly once; (b) **cascade discard** — each eligibility case of FR-022b (no dependents;
  all dependents never-confirmed incl. deleted ones and ones referencing X only through a queued
  edit; any confirmed dependent → refused; eligibility changed before confirm → no change), for a
  person and for an occasion; an injected failure mid-operation leaves 100% of records and queued
  changes unchanged; 0 confirmed transactions and 0 unrelated records or queued changes are ever
  removed; remaining queue order and numbering unchanged.
- **SC-013**: The full pull fetches every row of persons, occasions and transactions regardless of
  the server's page cap (complete beyond 1,000 rows per table); no timing target (timing of the
  Transactions list stays 005 SC-004).

## Reconciliation with earlier features (2026-12-03)

Spec 006 is the current authority for the rules below; the earlier documents keep their text as
history and carry an explicit note pointing here.

| Earlier rule | Status | Note added in |
|---|---|---|
| 004 FR-016 — discard of a blocked change | Amended by FR-022–022f (cascade discard / refusal for never-confirmed persons/occasions with dependents) | 004 spec.md, data-model.md §3 |
| 004 research R6 / data-model §6 — records sync independently; dependency rule deferred | Specified by FR-021–021d | 004 research.md, data-model.md §6 |

## Remaining questions

None. Mechanism decided in [plan.md](plan.md).

## Assumptions

- The full refresh from the server stays acceptable: 004 recorded a ceiling of about 2,000 rows
  per account before incremental refresh is needed; transactions grow faster than persons, so the
  plan must measure it (005 SC-004) rather than assume it.
- Single active device per account (004 D1); foreground-only sync (004 Q5).
- Requires 007 (store safety) and 005 (transaction storage, schema version 2, hold rule).
- No dependency is installed, no server change is applied, no migration is run and no device
  operation is performed during specification and planning.
