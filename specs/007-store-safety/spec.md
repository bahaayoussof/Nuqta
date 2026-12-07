# Feature Specification: Local Store Safety

**Feature Branch**: `feature/007-store-safety` (not created — branch creation needs an explicit user request, Constitution X)

**Created**: 2026-12-03

**Status**: Approved 2026-12-03 — split from 005. Decisions FR-025f, R4, R5 (and plan U3, U10, U11) were approved 2026-12-03 within 005, carried over by the user (2026-12-03); spec approved in full by the user 2026-12-03. Implementation authorized 2026-12-03 for Phases 1–2 (see tasks.md).

**Input**: User decision 2026-12-03: split Feature 005 (Transactions) into three features delivered in the order 007 → 005 → 006; this feature takes the local-store safety part.

## Context

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

Feature 004 opens a store by running migrations and writes before it knows the store's schema
version, and removes local data by opening the database (research F1–F4). This feature makes every
store open and every removal safe before any later feature changes the schema: the schema version
is read from the files first, a newer or unreadable store is never written, and every removal is
one file-level deletion under the existing removal marker.

**Release order**: 007 ships first and is releasable on its own (it changes no schema:
`SCHEMA_VERSION` stays 1). 005 (local transactions, schema version 2) and 006 (transaction sync)
follow and release together. Every device running 007 or later is already guarded when 005's v2
store arrives.

## Clarifications

### Session 2026-12-03 (from 005 review rounds 3–4 and clarify — user decisions)

- FR-025f approved: newer-schema detection before any unsupported database operation, a clear
  update-required state, never reset, delete or automatic downgrade. → FR-025f–025h.
- R4: explicit user-confirmed removal stays available for a newer-schema store, as a file-level
  removal that never opens, migrates or modifies the database; isolation and destructive
  confirmation preserved. → FR-025i, US1 #12, SC-012.
- R5: accepted limitation — shipped 004 builds have no guard; downgrade/side-load over an upgraded
  store is unsupported and may fail; no automatic deletion workaround. → FR-025j.
- Contradictions resolved: version check before migrations, in-flight reset or any write
  (FR-025f); no "rebuild from server" for newer schema (FR-025g); 002 supersession notes added;
  004 discard/recovery rules reconciled (§Reconciliation).
  *(shared bullet — the 002 and discard parts belong to 005 and 006)*
- Q: If the app cannot determine a store's schema version at all (unreadable/corrupt file, failed
  read), how should it treat that store? → A: Recovery screen with Retry plus explicit file-level
  removal; rebuild from server only after the version is proven supported and the queue empty.
  → FR-025k.
- Q: Should every local-data removal use the new file-level deletion, or only removals of
  newer-schema stores? → A: One file-level path for all removals (main file plus all side files,
  verified gone); 004 removal re-verified. → FR-025l, §Reconciliation.
- Q: Approve the exact ar/en copy for the update-required screen, the unreadable-store recovery
  action and the double-confirmed removal of an unreadable store? → A: Approved as drafted, with two
  Arabic edits: `unreadable.remove` = `احذف البيانات من هذا الجهاز`, `unreadable.finalConfirm` =
  `احذف نهائيًا`; Cancel is the default in both confirmations; Keep never touches database files;
  Remove starts only after both confirmations; no estimated count — the count is stated as unknown.
  → §Copy, FR-025i.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Saved data is never damaged by a store this version cannot use (Priority: P1)

*(was 005 US5 #11–#12; numbering kept)*

**Why this priority**: a newer or unreadable store written, migrated or reset by an older app can
lose unsynced changes; this must be in place before any feature raises the schema version.

**Independent Test**: with a store whose schema version is newer than the app's (committed only in
the write-ahead log, and in the main file), the app shows "update required", writes nothing and
offers only sign-out; explicit removal after two confirmations deletes exactly that account's four
files; every other removal uses the same path.

**Acceptance Scenarios**:

11. **Given** a store whose schema is newer than this app version understands, **When** the app
    opens it, **Then** an "update required" screen explains that the saved data is safe on this
    device and the app must be updated; nothing is written, synchronized, reset, rebuilt or
    deleted, and no "rebuild from server" action exists (FR-025f–h).
12. **Given** that update-required state (or a newer-schema inactive store), **When** the user
    explicitly chooses to remove that account's local data and confirms twice (warned that unsynced
    changes, of unknown number, are permanently lost), **Then** only that account's files are
    deleted at file level without the database being opened or modified; an interruption completes
    at the next start (FR-025i).
13. **Given** a store whose schema version cannot be determined (unreadable or corrupt file, a
    rollback journal, failed read), **When** the app opens it, **Then** the recovery screen offers
    Retry and the double-confirmed file-level removal only; rebuild from server is offered only
    after a later detection proves the version supported and the queue empty (FR-025k).
14. **Given** any removal of an account's local data (sign-out remove, inactive removal, rebuild
    from server, interrupted removal), **Then** it deletes the database file and its three side
    files without opening the database and verifies none remains (FR-025l).

### Edge Cases

- Store whose schema version cannot be read (corrupt/unreadable) → recovery screen with Retry and
  explicit file-level removal only; no rebuild until the version is proven supported and the queue
  empty (FR-025k).
- App killed during a removal → completed at the next start by the same file-level path, before
  any store is opened (FR-025i.3).

## Requirements *(mandatory)*

### Functional Requirements

*Store safety (moved from 005 FR-025f–FR-025l; IDs kept)*
- **FR-025f — Newer-schema detection first**: every time any store is opened — the current
  account's at start or sign-in, and inactive stores opened for deletion-status checks (004
  T063) — the app MUST determine the store's schema version **before** any upgrade step, owner
  check, reset of interrupted sends, record or queue read, setup, refresh, sync, or any other
  write. The detection itself MUST NOT write to the database content and MUST reflect committed
  changes still held in the store's write-ahead log (not only the main file). If the version is
  newer than this app version supports, the app stops there for that store.
- **FR-025g — Update-required state**: a newer-schema current store MUST show a dedicated,
  localized "update required" state (Arabic and English) explaining that the saved data is kept
  safely on this device and that the app must be updated to use it. It MUST NOT show or offer the
  004 recovery actions — retry upgrade, **rebuild from server**, reset — nor any automatic delete or
  downgrade; it MUST NOT synchronize or count/read the queue; it MUST NOT present the data as lost.
  It offers only: update guidance, and sign-out (FR-025i). A newer-schema inactive store is never
  opened for status checks and stays listed for explicit removal (FR-025i).
- **FR-025h — Never destroy automatically**: the app MUST never reset, truncate, rebuild, migrate,
  downgrade or automatically delete a newer-schema store; its files MUST stay byte-identical except
  through the explicit removal in FR-025i.
- **FR-025i — Explicit removal stays available (R4)**: the user's explicit, confirmed removals —
  sign-out "Remove from this device and sign out" (004 FR-027) and "Remove saved data from another
  account" (004 FR-017e) — MUST remain available for a newer-schema store and MUST remove it by
  deleting the account's database file and its side files (write-ahead log, shared-memory and
  rollback-journal files) at file level, **without opening, migrating, checkpointing or otherwise
  modifying the database**. Requirements:
  1. **Isolation**: only the files of the account being removed, located by that account's entry in
     the device's account index (current local account / inactive stores); never a file found only
     by name (004 IR-1), never another account's files, session or index entry.
  2. **Confirmation**: because this app version cannot read the store, the confirmation MUST say
     that the number of unsynchronized changes is unknown (never an estimate), that any
     unsynchronized changes in it are permanently lost, and that updating the app instead keeps
     them; it MUST require the second destructive confirmation; Cancel is the default in both;
     removal starts only after both; exact copy in §Copy.
  3. **Crash safety**: the removal runs under the existing durable removal marker (004 FR-027a); an
     interrupted removal completes at the next start by the same file-level path, before any store
     is opened, and never opens the newer-schema database.
  4. **No open handle**: the app holds no connection to that store (it never opened one beyond the
     read-only version detection, which is closed first).
- **FR-025l — One removal path**: every removal of an account's local data — sign-out "remove",
  "Remove saved data from another account", rebuild from server, and completion of an interrupted
  removal at start — MUST use the same file-level deletion: close this app's own connection to
  that store first, then delete the database file and its write-ahead-log, shared-memory and
  rollback-journal files without opening the database, then verify that none of the four remains;
  if any remains, the removal is incomplete, the durable removal marker stays and the removal is
  retried at the next start (004 FR-027a). Missing files count as already removed (repeatable).
  This replaces the 004 removal method (open, checkpoint, switch journal mode, delete); 004's
  removal tests and the device check of side-file removal (004 T055) MUST be repeated.
- **FR-025k — Undeterminable version**: if the schema version cannot be determined (file
  unreadable or corrupt, read fails), the store MUST be treated as unusable but possibly newer: it
  is never written, upgraded or synchronized; the recovery screen offers **Retry** (detection runs
  again) and the explicit, double-confirmed **file-level removal** of FR-025i (same "unknown number
  of unsynchronized changes" warning); **rebuild from server** (004 FR-032) MUST be offered only
  after a later detection proves the version is at most the supported one **and** the queue reads
  as empty. A failed upgrade of a store whose version *is* known and supported keeps 004 FR-031/032
  unchanged.
- **FR-025j — Unguarded older builds (R5, accepted limitation)**: builds released before
  007 (Feature 004 and earlier) contain no newer-schema guard. Installing or side-loading an older build
  over a store upgraded by this feature is **unsupported and may fail** (e.g. the older build may
  stop syncing or show errors). No automatic data deletion, reset or other destructive workaround
  is provided or proposed; the supported remedy is installing the current build. Documented in the
  release notes / known limitations.

### Copy (approved in 005 clarify 2026-12-03)

**Approved copy — update-required and unreadable-store removal (clarify 2026-12-03; namespace
`sync`, exact text)**

| Key | Arabic | English |
|---|---|---|
| `updateRequired.title` | يلزم تحديث التطبيق | Update required |
| `updateRequired.body` | بياناتك على هذا الجهاز محفوظة بصيغة أحدث من هذا الإصدار من التطبيق. حدّث التطبيق لفتحها. لم يتغير شيء في بياناتك. | Your data on this device was saved by a newer version of the app. Update the app to open it. Nothing in your data has changed. |
| `updateRequired.signOut` | تسجيل الخروج | Sign out |
| `init.upgradeFailed` (existing, reused for an unreadable store) | تعذّر فتح بياناتك على هذا الجهاز. لم تتغير بياناتك. | We couldn't open your data on this device. Your data has not been changed. |
| `unreadable.remove` | احذف البيانات من هذا الجهاز | Remove from this device |
| `unreadable.confirmTitle` | إزالة البيانات من هذا الجهاز؟ | Remove data from this device? |
| `unreadable.confirmBody` | لا يستطيع هذا الإصدار قراءة هذه البيانات، لذلك لا نعرف عدد التغييرات التي لم تُزامن. أي تغييرات لم تُزامن ستُحذف نهائيًا. تحديث التطبيق يحتفظ بها. | This version of the app can't read this data, so the number of unsynced changes is unknown. Any unsynced changes will be deleted for good. Updating the app keeps them. |
| `unreadable.continue` / `unreadable.cancel` | متابعة / إلغاء | Continue / Cancel |
| `unreadable.finalBody` | حذف هذه البيانات نهائيًا من هذا الجهاز؟ لا يمكن التراجع عن ذلك. | Delete this data from this device for good? This cannot be undone. |
| `unreadable.finalConfirm` | احذف نهائيًا | Remove for good |

Flow rules: from the update-required state, Sign out opens Keep / Remove / Cancel; **Keep**
deactivates the store and never touches its database files; **Remove** shows `confirmBody`
(Continue / Cancel) then `finalBody` (`finalConfirm` / Cancel) and starts only after both; **Cancel
is the default** in both confirmations; no estimated count of unsynchronized changes is ever shown
— the count is stated as unknown. The unreadable-store recovery screen (FR-025k) shows
`init.upgradeFailed` with `init.retry` and `unreadable.remove` (same two confirmations), never
`init.rebuild`.

### Key Entities

- **Store files** (existing, 004): one database file per account plus its write-ahead-log,
  shared-memory and rollback-journal side files.
- **Removal marker** (existing, 004 FR-027a) and **account index** (existing, 004 IR-1): used
  unchanged.

## Decisions (approved 2026-12-03 within 005, carried over by the user)

| # | Decision | Approved |
|---|---|---|
| FR-025f | Newer local schema | Detect first, update-required state, never reset/delete/downgrade/rebuild (FR-025f–h) |
| R4 | Removal of a newer-schema store | Explicit confirmed removal stays available; file-level, never opens/modifies the database; isolated; double confirmation; crash-safe (FR-025i) |
| R5 | Shipped 004 builds unguarded | Accepted limitation; downgrade/side-load over an upgraded store unsupported, may fail; no automatic deletion workaround (FR-025j) |

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-011**: Opening a store with a newer schema version (fixture with the newer version committed
  only in its write-ahead log, and one in the main file) shows the update-required state; the
  store's files are byte-identical before and after; no request is sent for that account; no
  reset, rebuild, retry-upgrade, delete or downgrade action is reachable from that state; inactive
  newer-schema stores are not opened by deletion-status checks.
- **SC-012**: Explicit removal of a newer-schema store (current via sign-out, inactive via "Remove
  saved data from another account") deletes exactly that account's database and side files, opens
  and modifies none of them first, leaves every other account's files, session and index entries
  byte-identical, requires the double confirmation with the "unknown number of changes" warning,
  and completes after a simulated interruption at the next start without opening the database.
  Every other removal (sign-out remove, inactive removal, rebuild, interrupted-removal completion)
  uses the same path and passes the same checks: 0 of the four files remain, a leftover file keeps
  the marker and is retried, and the 004 removal tests and side-file device check pass again.

## Reconciliation with earlier features (2026-12-03)

Spec 007 is the current authority for the rules below; the earlier documents keep their text as
history and carry an explicit note pointing here.

| Earlier rule | Status | Note added in |
|---|---|---|
| 004 data-model §5 — migrations run on open | Amended by FR-025f (version check before any step or write) | 004 data-model.md §5 |
| 004 FR-027a, FR-031, FR-032 — removal marker, upgrade recovery, rebuild from server | Amended by FR-025f–025l: newer-schema store → update-required, never rebuild/reset; undeterminable version → Retry/removal only; **all** removals use one file-level path under the same marker (replaces open-checkpoint-delete; 004 removal re-verified); FR-031/032 unchanged for known supported schema | 004 spec.md |

## Remaining questions

None. Mechanism decided in [plan.md](plan.md) (research R1, R2, R11).

## Assumptions

- App downgrade is not supported (Android blocks installing an older build over a newer one
  without uninstalling, which removes app data); builds with this feature (007 and
  later) guard against it (FR-025f–i); already-shipped 004 builds cannot (FR-025j, accepted).
- 007 adds no migration: `SCHEMA_VERSION = migrations.length = 1`. 005's migration 2 raises it to 2
  with no change to the detection code.
- 007 changes no transaction, sync or server behavior; 005 and 006 build on its detection, error
  categories and removal path.
- No dependency is installed, no server change is applied, no migration is run and no device
  operation is performed during specification and planning.
