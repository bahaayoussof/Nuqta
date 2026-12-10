# Feature Specification: Offline-First App Experience

**Feature Branch**: `feature/004-offline-first`

**Created**: 2026-10-28

**Status**: Clarified 2026-10-28; remediated after `speckit-analyze` 2026-10-28 — decisions D1–D6
approved (D6 as text only; revised ADR-022 rev. 2 and architecture draft re-approved as draft
content 2026-10-28; governance changes applied 2026-10-28 via T001–T003 — constitution 1.2.0,
ADR-022/023/024; RB-1a resolved at planning level by ADR-025 + ADR-026; local-first sync gating
ADR-026 2026-10-29 incl. amendment: OQ-2 resolved at planning level, local-access trade-off
accepted; D2 revised 2026-10-29 with "Sign out and keep"; RB-1b planning requirements defined,
still release-blocking until verified; final planning decisions 2026-10-29: no sign-out deletion
without an explicit choice, IR-1 approach decided at planning level — `expo-file-system`,
verification pending). Implementation
blocked until the user authorizes implementation, and
approves P1 edits at implementation time.

**Input**: User description: "Enable users to continue using supported app functionality without
an internet connection after registering, signing in, and successfully initializing their local
data. The app must save user changes locally and immediately, then synchronize those changes with
the server automatically when connectivity returns." (full brief: conversation of 2026-10-28 —
authentication/initialization, offline usage, automatic synchronization, single-device constraint,
acceptance criteria).

## Context

Today the app is online-only (ADR-004): every list, detail, add, edit and delete of Persons and
Occasions is a live server call, and a failed call shows an error. A known gap from 003 (ADR-004
"Known gap") is the **lost response**: the server saves, the answer never arrives, and a user retry
can create a duplicate. This feature replaces online-only behavior for the supported actions with
local-first behavior and closes that gap.

Constitution Principle IX lists "offline sync engine" as out of scope **unless explicitly approved
in a later spec**. This spec is that request. The amendment (D6) was applied 2026-10-28 by user
authorization (tasks T001–T003; constitution 1.2.0). Implementation still needs its own
authorization.

### Terms

- **Unsynchronized changes**: every change of an account not yet confirmed by the server —
  pending, in progress, and blocked together. Every count shown to the user uses this total
  unless it says "need attention" (blocked only).
- **User sign-out**: sign-out the user starts (account screen). Follows D2 (revised 2026-10-29):
  the user may always **keep** the data on the device as an inactive store, or explicitly remove
  it — with unsynchronized changes only after a second confirmation. A sign-out never removes
  local data without that explicit choice. The explicit removals — "Remove from this device and
  sign out" / "Delete and sign out", "Remove from this device" after a confirmed deletion, and
  "Remove saved data from another account" (FR-017e) — are the only paths that remove an
  account's local data. Nothing else ever deletes or locks it.
- **Current local account**: the account whose local data the app shows. It stays current without
  a valid session; it changes only when another account signs in, the user signs out (keep → it
  becomes inactive; explicit remove → removed), or the user removes the data
  (ADR-026).
- **Sync pause**: synchronization of an account is stopped while its local data stays fully usable
  (read and write). Reasons: the session expired or was rejected (`auth_required`), this device's
  deletion request has an uncertain outcome (`deletion_pending`), or the account's deletion is
  confirmed (`account_deleted`, permanent — local-only). A sync pause never deletes data and is
  never a user sign-out. Continued local use never implies that the account is still valid on the
  server.
- **Inactive store**: the local data of an account that is not the current local account. It is
  never shown or synced under another account and opens again only after its own account signs in,
  or is removed by the explicit "Remove saved data from another account" action. The current local
  account's store never becomes inactive because of an expired session or uncertain account status.
  (Supersedes the "session lock" term of 2026-10-28.)

## Clarifications

### Session 2026-10-28

Decisions given by the user before questioning (recorded as approved):

- D1 → A: conflicting local changes stay blocked until the user chooses "Keep mine" or "Use saved
  version"; the server version is revalidated immediately before any write; a newer server version
  is never overwritten using stale information.
- D2 → A: sign-out with pending changes shows the count and offers Sync now, Cancel, or
  Delete-and-sign-out; deleting unsynchronized data requires a second explicit confirmation.
- D3 → A: a rejected or expired session pauses synchronization and preserves local data;
  re-authentication as the same account is required before synchronization resumes.
- D5 → A: no app-imposed offline-duration limit, subject to session security and server
  authorization.
- P1: planned changes to existing Authentication / Persons / Occasions files may be planned;
  implementation needs explicit approval. P2: `expo-sqlite` approved in principle, not installed;
  compatibility uncertainty documented.

Questions:

- Q: Should each account's local database rely on the phone's own data protection, or also be
  encrypted by the app with its own key? → A: Option A — OS-level protection only; exclude the
  local database from Auto Backup and device-to-device transfer; verify release builds are not
  debuggable; no SQLCipher or new encryption dependency in this version; existing session-storage
  design unchanged, its security limitations documented separately.
- Q: Do you approve the drafted constitution, ADR and documentation changes as the text to be
  applied later? → A: Option A — drafts 1–6 in [governance-drafts.md](governance-drafts.md)
  approved as written for this spec; nothing applied yet; T001–T003 need separate explicit
  authorization.
- Q: Once the server has rejected the session, should the user still be able to open and change
  local data before signing in again? → A: Option A — locked: sign-in is required before any
  access to local data; the local database and all pending changes are preserved; after successful
  sign-in as the same account access is restored and synchronization resumes; a different account
  only accesses its own isolated store; pending data is never deleted automatically because of a
  session rejection.
- Q: When the user picks "Keep mine" in a conflict, should the app write only the fields they
  changed, or their whole version of the record? → A: Option A — changed fields only: revalidate
  the server version, apply only fields changed locally since the last server-confirmed copy on top
  of it, keep newer server values for untouched fields; on a same-field collision the local value
  wins; the write is guarded against concurrent server changes; if it fails or the server version
  changes again, the pending local change is preserved.
- Q (follow-up after analysis): If the user changed a field and then changed it back, does it count
  as "changed" for Keep mine? → A: Option (b) — no: at Keep mine time any field whose net local
  value equals the last server-confirmed value is excluded, so the server's newer value is kept.
- Q (follow-up): What does the app show after a restart when a locked account's data is on the
  device? → A: the normal Welcome screen plus a privacy-safe notice that saved data exists on this
  device and opens only after signing in again with the same account — no account identity, count
  of accounts, or record content before authentication.
- Q (follow-up): How is a locked store of an account deleted on the server handled? → A: stays
  Deferred; it **blocks the final release** until its lifecycle and interrupted-deletion behavior
  are decided and tested; no resolution is designed now.
- Q (follow-up): Are the revised ADR-022 (rev. 2) and the revised architecture draft (incl. the
  AsyncStorage keys `nuqta.pendingStoreRemoval` and `nuqta.lockedStores`) approved? → A: yes, as
  draft content only; applying governance (T001–T003) and implementation need separate
  authorization.
- Decision (user, 2026-10-28, RB-1): How is local data handled when this device deletes the
  account? → Account deletion needs a connection; an account counts as deleted only when the
  server confirms it, and then all of its local data (database, files, unsynchronized changes) is
  deleted, crash-safely; an uncertain outcome is never treated as success — the store stays
  locked and intact until the outcome is reconciled; pending changes are not synced first; no
  account-independent local data exists. Evidence of completion is a durable `account_deletions`
  record (ADR-025). *(Local-data parts superseded on 2026-10-29, next bullet.)*
- Decision (user, 2026-10-29, local-first usage with sync gating — ADR-026): an expired or
  rejected session, a network error, a `401` or a server error never locks local data and never
  counts as proof of deletion — local read/write continues, sync pauses, unsynchronized changes are
  kept and their status is shown. After a **confirmed** deletion the data stays usable on this
  device (local-only), sync for that account stops for good, the user is told the account no
  longer exists and chooses to keep the data or remove it (explicit confirmation). Local access is
  separated from sync permission; no automatic reassignment of local data or of an old queue to
  another account. **Supersedes** the Q3 answer (locked store), the 2026-10-28 rule "confirmed
  deletion removes all local data" and FR-017c "never usable without an account" (a deleted
  account's kept data is usable locally only). ADR-025's server protocol is unchanged.
- Directive (user, 2026-10-29, final consistency review): local data is never locked by being
  offline, an expired/rejected session, uncertain account status or a confirmed remote deletion —
  only synchronization pauses. Sign-out is aligned: with unsynchronized changes it may keep the
  data as an inactive store (D2 revised); removal stays a separate explicit action.
- Decision (user, 2026-10-29, ADR-026 amendment): signing in with a different account keeps the
  previous account's data inactive and isolated, without asking keep/remove first; a separate,
  explicit, confirmed action removes a selected inactive store (resolves OQ-2). Accepted
  trade-off: a rejected session or deleted remote account does not lock the current account's
  data — the device lock screen is the accepted primary protection; no app-level local lock.
- Decision (user, 2026-10-29, final planning decisions — ADR-026 "Final planning decisions";
  planning approval, not implementation verification): (1) **Sign out and keep on this device**
  approved — the store is deactivated and isolated, nothing deleted, its changes never synced under
  another account; local-data deletion is always explicit and user-confirmed, so a sign-out with
  zero unsynchronized changes also asks keep or remove instead of removing silently. (2) **IR-1**:
  `expo-file-system` selected as the proposed discovery approach with the safety requirements of
  §Limitations IR-1; compatibility and runtime verification pending; no dependency added now.
  (3) The explicit removal action stays in the authenticated app, not on Welcome;
  `nuqta.lockedStores` entries `{ userId, inactiveSince }` approved, subject to migration,
  corruption and recovery tests. (4) RB-1b stays release-blocking; RET-1 stays open, not blocking.
- Q: Must pending changes sync while the app is closed or in the background, or only while it is
  open? → A: Option A — foreground only: sync runs on app open, return to foreground, after each
  local save, and on the retry timer while the app is open; pending changes stay durable while the
  app is closed and sync on the next open; documented as a limitation in spec, UI, quickstart and
  acceptance tests; no background-task dependency or background sync in this version.

## Supported functionality

| Area | Offline (after initialization) | Online only |
|---|---|---|
| Persons | browse list, search, filter, view details, add, edit, delete (archive) | — |
| Occasions | browse list, search, view details, add, edit, delete (archive) | — |
| Account | view own profile as last loaded | sign-up, sign-in, email links, password reset, account deletion |
| Session | continue in the app with the current local account, even with an expired or rejected session (sync paused) | first sign-in, re-sign-in to resume sync |

Features that do not exist yet (Transactions, Home dashboard data) are out of scope; they adopt
this behavior in their own specs.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Use the app offline after setup (Priority: P1)

A user who has signed in at least once on this device, and whose data finished loading there, opens
the app without internet. They see their persons and occasions exactly as last known, search them,
open details, and add, edit, or delete records. Every change appears immediately and survives
closing the app.

**Why this priority**: This is the feature's core value; without it nothing else matters.

**Independent Test**: Sign in online, wait for "ready", turn on airplane mode, force-close and
reopen the app, then add/edit/delete a person and an occasion; verify each change is visible at once
and still present after another force-close.

**Acceptance Scenarios**:

1. **Given** a signed-in user whose local data is initialized, **When** they open the app with no
   connectivity, **Then** they reach the main app (not an error or sign-in screen) and see their
   persons and occasions as last synchronized plus their own unsynchronized changes.
2. **Given** the user is offline, **When** they save a new person, **Then** the person appears in
   the list and details within 1 second, marked as "saved on this device, waiting to sync".
3. **Given** the user saved changes offline, **When** the app is force-closed or the device
   restarts and the app is reopened offline, **Then** every saved change is still present and still
   marked as waiting to sync.
4. **Given** the user is offline, **When** they edit and then delete (archive) the same occasion,
   **Then** the occasion disappears from the active list immediately and both changes are kept in
   order for synchronization.
5. **Given** the user is offline, **When** they attempt an online-only action (e.g. account
   deletion), **Then** the app explains that it needs a connection and changes nothing.

---

### User Story 2 - Changes synchronize automatically (Priority: P1)

When connectivity returns and the session is valid, the app sends pending changes to the server in
the order they were made, without user action, and shows when everything is synchronized.

**Why this priority**: Local changes that never reach the server would be lost with the device;
offline use without automatic sync is unsafe.

**Independent Test**: Make 5 changes offline across two records, restore connectivity with the app
open, and verify on the server that all 5 are applied once, in order, and the app shows
"all changes synced".

**Acceptance Scenarios**:

1. **Given** pending changes and the app in the foreground, **When** connectivity returns, **Then**
   synchronization starts automatically and the pending count reaches zero.
2. **Given** pending changes, **When** the app is opened while online, **Then** synchronization
   starts without user action.
3. **Given** an offline create, edit, and delete of the same record, **When** they synchronize,
   **Then** the server ends in the state of the last change, and no step was applied before the
   step that preceded it.
4. **Given** a change was applied by the server but its response was lost (timeout, connection
   drop, app killed mid-request), **When** synchronization retries, **Then** the server holds
   exactly one copy of the effect (no duplicate record, no double application).
5. **Given** synchronization is interrupted by app termination, **When** the app is reopened,
   **Then** it resumes from the first unconfirmed change and no confirmed change is sent again with a
   new effect.
6. **Given** synchronization finished, **When** the server's answer differs from what was saved
   locally (e.g. server-assigned timestamps), **Then** the local record adopts the server's values
   unless the record still has unsynchronized changes, in which case the fields those changes
   touched keep their local values and every other field shows the server's value (FR-019).
7. **Given** pending changes and the app closed (or in the background), **When** connectivity
   returns, **Then** nothing is sent until the app is opened; on the next open the changes are still
   present and synchronize automatically.

---

### User Story 3 - Know the state of my data (Priority: P2)

The user can always tell whether their data is fully synchronized, waiting to sync, synchronizing,
or blocked by a problem that needs them, both app-wide and per affected record.

**Why this priority**: Users must trust that offline changes are safe and must see problems they
need to fix; silent states cause data-loss surprises.

**Independent Test**: Drive the app through each state (offline with pending, syncing, synced,
blocked) and verify the app-wide indicator and the per-record marker show the matching localized
state in Arabic and English.

**Acceptance Scenarios**:

1. **Given** no unsynchronized changes and a successful last sync, **Then** the app-wide indicator shows
   "synced" (or stays unobtrusive) and no record carries a pending marker.
2. **Given** pending changes while offline, **Then** the indicator shows "N changes saved on this
   device — they sync while the app is open and online" and each affected record shows a pending
   marker.
3. **Given** synchronization is running, **Then** the indicator shows "syncing".
4. **Given** one or more changes are blocked, **Then** the indicator shows "N changes need your
   attention", and opening it lists each blocked change with the record, the reason in plain
   language, and the available recovery actions.
5. **Given** any state, **Then** every status text is localized (Arabic RTL and English) and
   announced to screen readers.

---

### User Story 4 - Recover from sync problems without losing data (Priority: P2)

When the server rejects a change (validation error, the record changed or was deleted elsewhere,
permanent failure) or the session expires, the user's unsynchronized data is kept, the problem is
explained, and the user has a clear recovery path.

**Why this priority**: The requirement "never silently discard locally saved changes" is only met
if every failure path keeps the data and offers recovery.

**Independent Test**: Inject each failure type (validation rejection, record changed on the server,
record archived on the server, session rejected, server error) during sync and verify the local
change is kept, the reason is shown, and the stated recovery action completes.

**Acceptance Scenarios**:

1. **Given** the server rejects a change as invalid, **When** sync processes it, **Then** the change
   is marked blocked with the reason, the user's values stay visible, other records' changes keep
   synchronizing, and the user can edit the record (which retries with the corrected values) or
   explicitly discard the change after confirmation.
2. **Given** a temporary failure (no connection, timeout, server unavailable, rate limit), **When**
   sync fails, **Then** the change stays pending (not blocked) and is retried automatically with
   increasing delay; the user is not asked to act.
3. **Given** the server no longer accepts the session (expired and not renewable, or revoked),
   **When** the app learns of the rejection, **Then** sync pauses, the user keeps reading and
   changing the local data, unsynchronized changes are kept and shown as waiting, and the app offers
   "Sign in again to sync"; after the same account signs in, synchronization resumes from where it
   stopped (D3 as revised by ADR-026).
4. **Given** the record was changed on the server since this device last saw it (another device,
   D1), **When** the pending change is sent, **Then** it is not applied blindly; it is marked
   "needs your decision" and the user chooses "Keep mine" or "Use saved version".
5. **Given** a blocked change, **When** the user discards it after confirmation, **Then** the record
   returns to the last server-confirmed state (or disappears if it was never created on the server).
6. **Given** any failure, **Then** no locally saved change is removed unless the user explicitly
   confirmed its removal.
7. **Given** A's sync is paused because the session was rejected, **When** account B signs in
   instead, **Then** B only accesses B's own store; A's store becomes inactive with its
   unsynchronized changes untouched and is never sent with B's session.
8. **Given** a conflict where this device changed the phone and the server copy has newer notes,
   **When** the user chooses "Keep mine", **Then** the server ends with this device's phone and the
   server's newer notes (only locally changed fields are applied).
9. **Given** the user chose "Keep mine", **When** the server version changes again before the write
   lands (or the write fails), **Then** nothing is overwritten, the local change stays pending or
   blocked as a conflict, and the user can decide again.
10. **Given** a conflicting change of a record is followed by more queued changes of the same record,
    **When** the user chooses "Keep mine" and all changes then synchronize, **Then** none of the
    queued changes reverts a field the user did not change in it.
11. **Given** the user chose "Keep mine" and a second conflict follows, **When** the user chooses
    "Keep mine" again, **Then** fields the user never changed keep the latest server values.
12. **Given** the conflicting change is a delete (archive) of a record the other device edited,
    **When** the user chooses "Keep mine", **Then** the record is archived on the server; **When**
    the user chooses "Use saved version", **Then** the archive is discarded and the record shows the
    server's current values.
13. **Given** the server rejects the session **when the app opens**, **Then** the same sync pause
    applies as during sync: the user keeps using the local data, sync is paused with "Sign in
    again to sync", nothing is deleted, and signing in again as the same account resumes sync.
14. **Given** the user changed a field and then changed it back to its last server-confirmed value,
    and the other device changed that field, **When** the user chooses "Keep mine", **Then** the
    server keeps the other device's value for that field, and the user's other changed fields are
    applied.

---

### User Story 5 - Account isolation, sign-out and switching accounts (Priority: P2)

Each account's local data is separate on the device. Signing out, switching accounts, and deleting
the account handle local data safely and never mix or expose another account's data.

**Why this priority**: Local storage introduces a new place where one user's sensitive data could
leak to another user of the same device.

**Independent Test**: Sign in as A, create offline data, sign out per D2, sign in as B: B sees only
B's data; sign back in as A: A's server data loads and nothing of B is visible.

**Acceptance Scenarios**:

1. **Given** account A has local data, **When** account B signs in on the same device, **Then** B
   never sees, syncs, or can open A's data, and A's unsynchronized changes are never sent with B's
   session.
2. **Given** account A has no unsynchronized changes, **When** A signs out, **Then** the app asks
   whether to **Sign out and keep on this device** (A's store becomes inactive) or **Remove from
   this device and sign out** (A's local data is removed — nothing is lost, it all exists on the
   server), or Cancel; nothing is removed without that explicit choice; then the app returns to
   Welcome.
3. **Given** account A has unsynchronized changes (pending, in progress or blocked), **When** A asks
   to sign out, **Then** the app warns with their total count and offers Sync now (if online),
   Cancel, **Sign out and keep on this device** (A's store becomes inactive and isolated; its
   changes sync again only after A signs in), or Delete and sign out after a second explicit
   confirmation (D2 as revised 2026-10-29).
4. **Given** the user deletes their account (online), **When** the server confirms deletion,
   **Then** the app explains that the account no longer exists and that its data is still on this
   device; sync for it stops for good (unsynchronized changes are never uploaded, to any account);
   the user chooses **Keep on this device** (data stays usable locally only) or **Remove from this
   device** (second confirmation, then all of it is removed).
5. **Given** A is the current local account, **When** the app opens offline or with an expired or
   rejected session, **Then** only A's local data is opened.
6. **Given** the sign-out dialog, **When** the user taps Sync now and afterwards any change is still
   unconfirmed (blocked, failed temporarily, or offline), **Then** sign-out does not proceed; the
   dialog is shown again with the remaining count; this repeats on every Sync now until all changes
   are confirmed (then the zero-count choice of #2 is shown) or the user chooses Cancel, Sign out
   and keep, or Delete and sign out.
7. **Given** a user sign-out or a confirmed "Remove from this device" is interrupted (app killed)
   between its steps, **When** the app is opened again, **Then** the removal is completed before any local data
   is opened, and no change the user chose to delete is ever opened or sent again.
8. **Given** an inactive store exists on the device (another account signed in, then signed out)
   and Welcome appears, **Then** it shows a notice that saved data exists on this device and opens
   only after signing in again with the same account, without showing any account identity,
   number of accounts, or record content (FR-017b).
9. **Given** the user confirmed account deletion, **When** the request times out, the connection
   drops, or the server answers with an error or `401`, **Then** the account is not treated as
   deleted: its local data stays usable, sync stays paused ("Confirming account deletion"), and the
   app checks the deletion's outcome again later.
10. **Given** the server deleted the account but its answer was lost (or the app was killed before
    the answer arrived), **When** the app is online again — even after the session has expired —
    **Then** it learns that the deletion completed, sync for that account stops for good, and the
    user gets the keep/remove choice of #4; nothing is removed without that choice.
11. **Given** a deletion whose outcome is uncertain, **When** the outcome turns out to be "not
    deleted" (the server reports the account still exists; an ordinary sign-in of the same account
    never counts, user decision 2026-11-02), **Then** sync resumes with all unsynchronized changes (including those made
    while it was paused) and the user is told the deletion did not complete.
12. **Given** the same deletion request is sent more than once, **Then** the account is deleted at
    most once and the outcome is the same.
13. **Given** someone holds a deletion request identifier that is not theirs, **When** they ask for
    its outcome, **Then** they learn nothing (the answer is the same as for an unknown request).
14. **Given** the account was deleted from another device or by support, **Then** this device
    cannot confirm the deletion: it sees only a rejected session, so the data stays usable with
    sync paused ("Sign in again to sync"), is never deleted automatically, and can be removed by
    user sign-out (D2) or, once another account is current, by "Remove saved data from another
    account" (FR-017e) (§Limitations RB-1b).
15. **Given** the current local account's sync is paused or the account is deleted, **When**
    another account signs in, **Then** the old store becomes inactive without any keep/remove
    question; no local data or queued change is reassigned to, shown under or sent with the new
    account.
16. **Given** inactive stores exist, **When** the user opens "Remove saved data from another
    account" on the current account's screen, **Then** each inactive store is listed only as "Saved
    data from another account — inactive since {date}" (no name, email or content), and removing
    the selected one requires a confirmation that warns its unsynchronized changes are lost.
17. **Given** the removal of an inactive store is interrupted (app killed), **When** the app opens
    again, **Then** the removal completes before any store is opened, the removed data is never
    shown or sent, and the current account's data, session and queue are unchanged.
18. **Given** a removal is requested for a store, **Then** it can never target the current local
    account's store (that one is removed only by user sign-out D2 or "Remove from this device").

---

### User Story 6 - First-time setup is online and safe (Priority: P1)

Registration and the first sign-in on a device require a connection. After sign-in, the app loads
the account's data onto the device; offline use is enabled only when that load completed. An
interrupted load never leaves a half-initialized state that pretends to be complete.

**Why this priority**: Offline use on top of incomplete data would show wrong lists and could
produce wrong decisions.

**Independent Test**: Sign in, kill the app or cut connectivity during initial loading, reopen:
the app shows the setup state with retry (online) or "connect to finish setup" (offline), and after
completion shows all server data.

**Acceptance Scenarios**:

1. **Given** no connectivity, **When** a user tries to sign up or sign in, **Then** the app explains
   that a connection is required (existing behavior kept).
2. **Given** sign-in succeeded, **When** initialization runs, **Then** the app shows a "preparing
   your data" state until all of the account's persons and occasions are stored locally.
3. **Given** initialization is interrupted (app killed, connection lost, server error), **When** the
   app is reopened, **Then** it restarts initialization from a clean state; offline use stays
   disabled until it completes; no partially loaded list is shown as complete.
4. **Given** the app is updated and its local storage format changes, **When** the app opens,
   **Then** existing local data and unsynchronized changes are carried over intact; if the upgrade
   fails, the app keeps the old data untouched, shows a recovery screen, and never deletes
   unsynchronized changes.

---

### User Story 7 - Single-device constraint is explicit (Priority: P3)

The initial release assumes one active device per account. Using the same account on a second
device does not corrupt or silently overwrite data; it triggers the defined policy (D1).

**Why this priority**: The constraint keeps the release simple, but server-side conflicts are still
possible and must have defined, safe behavior.

**Independent Test**: Edit the same person on two devices (or device + direct server change) while
one is offline; reconnect: the offline device's change is not silently applied over the newer server
state and the user gets the D1 decision.

**Acceptance Scenarios**:

1. **Given** the record was changed on the server after this device last synchronized it and this
   device has an unsynchronized change for it, **When** sync sends the change, **Then** D1 applies.
2. **Given** the record was changed on the server and this device has no unsynchronized change for it,
   **When** the device refreshes, **Then** it shows the server version (no prompt).
3. **Given** the record was archived on the server and this device has a pending edit, **When** sync
   sends it, **Then** the edit is blocked with "this record was deleted on another device"; the user
   can only discard the change (archived records are not editable), after seeing its values.
4. **Given** the in-app help/documentation, **Then** it states that the release supports one active
   device per account and what happens otherwise.

### Edge Cases

- Offline create then edit then delete of the same record before any sync → all three are sent in
  order; final server state = archived; one server row.
- The lost-response case on create, edit and delete → exactly one effect each (US2 #4).
- Connectivity flaps during a sync batch → no change is applied twice; remaining changes resume.
- Device clock wrong → ordering does not depend on device time.
- A blocked change on record X → changes to other records keep synchronizing; later changes to X
  wait behind the blocked one (order preserved per record).
- The user edits a record whose change is blocked by a validation rejection → the edit's changed
  fields are merged into the blocked change (new values win) and the change is retried.
- The user saves an edit that changes no field → no change is recorded.
- A very large pending queue (e.g. 500 changes after a long offline period) → all synchronize
  without user action and without freezing the UI.
- Storage full when saving locally → the save fails visibly with a clear message; nothing is shown
  as saved that was not saved.
- Session access token expired while offline → the app keeps working offline; renewal is attempted
  when online; an explicit server rejection pauses sync and offers "Sign in again to sync" — local
  use continues.
- App opened offline with a stored session but initialization never completed → "connect to finish
  setup" state with retry; no main app.
- Account deleted from another device / by support while this device is offline → on reconnect the
  session is rejected and sync pauses (D3); local data stays usable and is never deleted
  automatically; an account that no longer exists cannot sign in or receive changes, so its
  unsynchronized changes cannot be delivered and this device has no evidence of the deletion
  (RB-1b, §Limitations). A deletion **started on this device** is different: its outcome is
  always recoverable (FR-028a–e).
- Server data refresh arrives while the user has a form open on a pending record → the pending
  local values are not overwritten.
- Two app processes/instances writing the same local data (Android) → not possible by platform for
  this app; local writes are still atomic.

## Requirements *(mandatory)*

### Functional Requirements

**Initialization and access**

- **FR-001**: Sign-up, first sign-in on a device, and re-sign-in after a rejected session MUST
  require connectivity (existing behavior).
- **FR-002**: After a successful sign-in, the system MUST load all of the account's supported data
  (persons and occasions, active and archived) onto the device before enabling the main app for
  that account on that device.
- **FR-003**: Initialization MUST be all-or-nothing: an interrupted initialization MUST NOT be
  treated as complete, and the next attempt MUST start from a clean state for that account.
- **FR-004**: Once initialized, the app MUST open into the main app with the current local
  account's data even without connectivity and even when its session has expired or was rejected
  (sync paused), and MUST NOT block on a server session check.
- **FR-005**: An initialized account's local data MUST be refreshed from the server on app open and
  after each successful synchronization when online, without overwriting records that have
  unsynchronized local changes.

**Local changes**

- **FR-006**: Add, edit, and delete (archive) of persons and occasions MUST be saved locally and
  reflected in every affected screen without waiting for the server.
- **FR-007**: A local save MUST be atomic: the record change and its pending-sync entry are stored
  together or not at all; a save the user saw as successful MUST survive app termination and device
  restart.
- **FR-008**: Validation rules of the existing features (required fields, lengths, phone format,
  allowed types) MUST be enforced before a change is saved locally.
- **FR-009**: Locally created records MUST receive their permanent identifier on the device, so the
  record keeps the same identity before and after synchronization.

**Synchronization**

- **FR-010**: The system MUST synchronize pending changes automatically while the app is open
  (foreground), online, and holding a session the server accepts — on app open, on return to the
  foreground, after each local save, and on the retry timer (which also detects returning
  connectivity) while the app is open.
- **FR-010a**: The system MUST NOT start synchronization while the app is closed or in the
  background in this release; a request already in flight when the app leaves the foreground may
  complete or be cut off by the operating system (safe: FR-012). Pending changes MUST remain durable
  while the app is closed and MUST synchronize on the next app open. This limitation MUST be stated
  in the app-wide pending indicator (FR-021), in the user sign-out dialog (FR-027), and in the
  documentation (see §Limitations).
- **FR-011**: Pending changes MUST be applied on the server in the order they were made for each
  record; a change MUST NOT be sent before all earlier changes of the same record are confirmed.
- **FR-012**: Every change MUST carry a unique change identifier so that sending it more than once
  produces the server effect exactly once (no duplicate records, no repeated application).
- **FR-013**: A change MUST be removed from the pending list only after the server confirmed it, or
  after the system proved the server already holds its effect.
- **FR-014**: Temporary failures (no connection, timeout, server 5xx, rate limiting) MUST keep the
  change pending and retry automatically with increasing delay (bounded maximum delay), with no
  attempt limit; they MUST NOT block the change or ask the user to act. Only a failure the system
  cannot classify MAY become blocked, and only after repeated attempts (never discarded).
- **FR-015**: Permanent failures (server validation rejection, not permitted, record changed or
  deleted on the server) MUST mark the change blocked with a reason, keep the user's values, keep
  later changes of the same record waiting, and let changes of other records continue.
- **FR-016**: A blocked change MUST offer: edit-and-retry (when the record is still editable) and
  discard-after-confirmation; a change-conflict MUST offer the D1 choices.
  > **Amended 2026-12-03 by `specs/006-transactions-sync/spec.md` FR-022–022f** (moved from 005 by
  > the 2026-12-03 split): discarding the
  > never-confirmed creation of a person or occasion that transactions depend on is either a
  > **cascade discard** (all dependents never confirmed: distinct destructive confirmation, one
  > atomic step removing the record and exactly those transactions with their queued changes) or
  > **refused** (any dependent confirmed by the server). Discard without dependents, and discard of
  > a confirmed record's queued edits, are unchanged.
- **FR-016a**: "Keep mine" MUST revalidate the current server version and apply only the fields
  changed locally since the last server-confirmed copy on top of it; untouched fields keep the
  server's values; a field changed on both sides takes the local value. The write MUST be guarded
  by the revalidated version; if it fails or the version changed again, the local change MUST stay
  preserved (pending on a temporary failure, blocked as a conflict otherwise). This MUST also hold
  for every later queued change of the same record and for repeated conflicts: no change may ever
  send a field the user did not change in that change. A field counts as changed only if its net
  local value differs from the last server-confirmed value: a field changed and then changed back
  MUST be excluded at Keep mine time (the server's value is kept), while the record's other
  changed fields and later queued edits are preserved.
- **FR-016b**: For a conflicting delete (archive), "Keep mine" MUST archive the record at the
  revalidated version; "Use saved version" MUST discard the archive and show the revalidated server
  values. "Use saved version" in any conflict MUST revalidate the server version first and show the
  server's current values, not an older copy.
- **FR-017**: When the session expires or the server rejects it — at app open or during
  synchronization — or a request fails with a network error, `401` or server error, the app MUST
  NOT lock or hide the current local account's data: local read/write continues, synchronization
  MUST pause (`auth_required`, or the normal retry for temporary failures), and all unsynchronized
  changes MUST be kept and shown as waiting. After the same account signs in again,
  synchronization MUST resume from the first unconfirmed change (D3 as revised by ADR-026). A
  sync pause MUST NEVER delete local data or unsynchronized changes, MUST NEVER run the user
  sign-out removal (FR-027), and MUST NEVER be treated as proof of account deletion.
- **FR-017a**: Local access and sync permission are separate. Sync runs only for the current
  local account, only while the server accepts that account's own session, and never for a store
  whose sync is paused for `deletion_pending` or `account_deleted`. Signing in as a different
  account MUST make the old store inactive; its data and queue MUST NEVER be reassigned to, shown
  under, or sent with the new account (no account-reassignment mechanism exists in this release).
- **FR-017c**: The app MUST NOT keep anonymous local data: every local record belongs to exactly
  one account's store. Persons and Occasions are used only as some account's data — after a
  confirmed deletion, that account's kept data is usable locally only and is never synced.
- **FR-017b**: While at least one inactive store (or IR-1 unverified candidate file, §Limitations)
  exists on the device and no session is active,
  the Welcome screen MUST show a notice that saved data exists on this device and opens only after
  signing in again with the same account. Before authentication the app MUST NOT show any account
  identity (name, email, id), number of accounts, or record content. The notice disappears when no
  inactive store remains.
- **FR-017d**: The app MUST state that continued local use does not mean the account is still
  valid or reachable on the server (sync-paused and deleted-account indicators, FR-021); keeping a
  deleted account's data MUST be described as not restoring the account.
- **FR-017e**: The current account's screen MUST offer "Remove saved data from another account":
  it lists inactive stores labelled only by the date they became inactive, removes the selected
  one after explicit confirmation (warning that its unsynchronized changes are lost), runs the
  crash-safe removal sequence (FR-027a) scoped to that store only, and MUST NOT affect the current
  local account's store, session or queue. The action exists only inside the authenticated app,
  never on Welcome. Signing in with another account MUST NOT require this decision first.
- **FR-018**: Each request MUST time out after a bounded time so a hanging connection cannot stall
  synchronization indefinitely; a timed-out change is treated as a temporary failure whose effect
  may or may not have happened (FR-012 makes the retry safe).
- **FR-019**: After a confirmed change, the local record MUST show the server's confirmed values
  with the record's remaining unsynchronized changes applied on top (only the fields those changes
  touched).
- **FR-020**: The system MUST NOT silently discard a locally saved change under any failure,
  upgrade, sign-in, or refresh path; removal requires the server's confirmation or the user's
  explicit confirmation.

**Status and feedback**

- **FR-021**: The app MUST show an app-wide synchronization state: synced, pending (with count,
  offline or waiting), syncing, needs attention (with count). The pending state MUST say that
  changes are kept on this device and sync while the app is open (FR-010a). It MUST also show the
  sync-pause states: sign in again to sync (`auth_required`), confirming account deletion
  (`deletion_pending`), and account no longer exists — data on this device only
  (`account_deleted`).
  > **Note (2026-12-09, spec 010-settings-screen, applies when 010 ships):** the app-wide state
  > moves to the Settings screen only, as an always-shown row (synced state shown too); it is no
  > longer shown on Home, Persons, Transactions or Occasions. States, copy and actions are
  > unchanged. See 010 FR-004–FR-004e.
- **FR-022**: Each record with a pending or blocked change MUST show a marker in lists and details.
- **FR-023**: A "needs attention" view MUST list each blocked change with record, reason in plain
  language, and recovery actions.
- **FR-024**: All new copy MUST exist in Arabic and English, follow RTL/LTR rules, and be
  accessible to screen readers (Constitution VI).
- **FR-025**: Online-only actions attempted offline MUST explain that a connection is needed and
  change nothing.

**Accounts and data protection**

- **FR-026**: Local data MUST be stored separately per account; the app MUST only open the local
  data of the current local account (§Terms) and MUST never send one account's unsynchronized
  changes with another account's session.
- **FR-027**: User sign-out MUST follow D2, counting all unsynchronized changes (pending, in
  progress and blocked). With a count above zero, sign-out MUST NOT proceed except through Sign
  out and keep on this device (the store becomes inactive and isolated, never removed), Delete and
  sign out with a second confirmation, or after Sync now has confirmed every change (a Sync now
  that leaves any change unconfirmed redisplays the dialog with the remaining count). With a count
  of zero — or after Sync now confirmed everything — the app MUST ask the user to choose Sign out
  and keep on this device or Remove from this device and sign out (or Cancel); local data MUST be
  removed only on that explicit choice, never merely because a sign-out occurred. A sign-out MUST
  NEVER remove unsynchronized changes without the second confirmation. Sign out and keep MUST NOT
  delete data or pending changes, and those changes MUST NEVER be synchronized under another
  account.
- **FR-027a**: Removal of an account's local data (user sign-out, "Remove from this device",
  "Remove saved data from another account") MUST be
  recorded durably before it starts and completed on the next app open if interrupted, before any
  local data is opened; an interrupted removal MUST never leave confirmed-for-deletion changes that
  can be opened or sent.
- **FR-028**: After a confirmed account deletion, synchronization for that account MUST stop
  permanently (`account_deleted`); its unsynchronized changes MUST NOT be uploaded to any account;
  the app MUST tell the user that the account no longer exists and that its data remains on this
  device, and offer **Keep on this device** or **Remove from this device**. Removal requires a
  second explicit confirmation, then removes the database, its files and all unsynchronized
  changes (FR-027a), affects no other account, and is never presented as proof of the server-side
  deletion. Kept data stays usable locally only. Account deletion requires a connection (FR-025).
- **FR-028a**: Before the deletion request is sent, the app MUST durably record the deletion
  request (identifier and a secret only this device holds) in the account's local data and pause
  the account's sync (`deletion_pending`); local use continues.
- **FR-028b**: Only a server confirmation of success, or a later server answer that the recorded
  deletion completed, MAY be treated as deletion. A timeout, network error, `401`, invalid
  credentials, server error, outage, or an "unknown" answer MUST NOT.
- **FR-028c**: While the outcome is uncertain the account's local data MUST stay usable and
  intact with sync paused, and the app MUST check the outcome again on app open, return to
  foreground and user retry while online — without needing a valid session.
- **FR-028d**: If the server's trusted status answer shows the account still exists (a sign-in of
  the same account is not proof, user decision 2026-11-02), the deletion counts as failed: the record is cleared, sync resumes with all
  unsynchronized changes, and the user is told. No local data is discarded.
- **FR-028e**: The outcome of a deletion request MUST be revealed only to the device that created
  it; repeating a request MUST delete at most once.
- **FR-029**: Local data MUST be stored only in the app's private storage, protected by the
  operating system's data protection (no app-level database encryption in this release, D4), and
  MUST NOT be written to logs.
- **FR-029a**: The local database files MUST be excluded from the platform's cloud backup and
  device-to-device transfer, so a restored or transferred device never receives another device's
  local data or unsynchronized changes.
- **FR-029b**: Release builds MUST NOT be debuggable (no `run-as` access to app-private files);
  verified before release.
- **FR-030**: The server MUST remain the authorization boundary: every synchronized change is
  checked by the existing per-owner rules; the device's local copy is never trusted for ownership.

**Upgrades and recovery**

- **FR-031**: Local storage format upgrades MUST be atomic and preserve all local data and pending
  changes; a failed upgrade MUST leave the previous data untouched and show a recovery screen with
  retry.
- **FR-032**: If local data of an account with no unsynchronized changes (pending, in progress or
  blocked) is unusable, the app MAY rebuild it from the server (online) after telling the user; if
  any unsynchronized change exists it MUST NOT rebuild without the user's explicit confirmation.
  > **Amended 2026-12-03 by `specs/007-store-safety/spec.md` FR-025f–025l** (moved from 005 by the
  > 2026-12-03 split; FR-027a, FR-031,
  > FR-032): the store's schema version is checked before any upgrade or write. A store whose schema
  > is **newer** than the app supports is not "unusable" in the FR-032 sense: it shows an
  > update-required state, never offers retry-upgrade, rebuild from server, reset or delete, and is
  > never written. Explicit user-confirmed removal (FR-027, FR-017e) stays available for it. **All**
  > removals (sign-out remove, inactive removal, rebuild, interrupted-removal completion) now use one
  > file-level deletion that never opens the database and verifies the main, `-wal`, `-shm` and
  > `-journal` files are gone (007 FR-025l), still under the FR-027a durable removal marker. A store
  > whose version cannot be determined gets Retry and removal only, no rebuild (007 FR-025k).
  > FR-031/032 apply unchanged to stores of a known, supported schema.

**Single-device constraint**

- **FR-033**: The release MUST document that one active device per account is supported.
- **FR-034**: The server MUST detect that a record changed since this device's last known version
  and reject a stale change instead of applying it; the device MUST then apply D1.
- **FR-035**: Records changed on the server without any unsynchronized local change MUST simply be refreshed
  to the server version.

**Observability**

- **FR-036**: The device MUST keep a bounded local history of synchronization attempts (time,
  change identifier, outcome category — never record contents) for diagnosis, and development
  builds MUST log sync outcomes without personal data.
- **FR-037**: The signed-in user's profile MUST be stored in the account's local store at
  initialization and refreshed after each successful online session check, so it can be shown
  offline as last loaded.

### Key Entities

- **Local record**: the device copy of a person or occasion — the same fields as the server record
  plus the server version it was last synchronized at and its sync state (synced, pending, blocked).
- **Pending change**: one user action awaiting synchronization — change identifier, record type and
  identifier, kind (create, edit, archive), the values to apply (create: all fields; edit: only the
  fields that edit changed), sequence (order of creation), attempt count, state (pending, in
  progress, blocked) and the last failure reason.
- **Account store**: the per-account set of local records, unsynchronized changes, initialization
  state and sync history; exists only for an account that signed in on this device.
- **Server record version**: a per-record value on the server that changes on every update; used to
  detect stale changes (FR-034) and to prove a change was already applied (FR-013).
- **Sync attempt log entry**: time, change identifier, outcome category; no record contents.
- **Account-deletion record**: server-side evidence of a deletion started on this device —
  request identifier, a verifier of the device's secret, and whether the account still exists;
  no personal data; kept after the account is gone.

## Product decisions

These affect user data. All were decided by the user on 2026-10-28 (see §Clarifications); D6 is
approved as text (incl. the revised ADR-022 rev. 2 and architecture draft) and applied
2026-10-28 (T001–T003).

- **D1 — Same account on another device (conflict policy)** — **Approved 2026-10-28**: server
  detects stale changes per record (FR-034). On conflict the local change is **kept and blocked**
  as "changed on another device"; the user sees both values and chooses **Keep mine** or **Use
  saved version** (discard local change, after confirmation). Keep mine revalidates the server
  version and applies only locally changed fields (FR-016a, Clarification Q4); a newer server
  version is never overwritten using stale information. If the server record was archived, only
  discard is possible (archive is one-way). No automatic merge and no per-field choice screen. *Rejected alternatives*: last-write-wins (silently overwrites the
  other device's data); first-write-wins without prompt (silently discards local change); an
  "active device" lock that blocks the second device (more server work, still needs the same
  conflict handling for changes made before the lock).
- **D2 — Sign-out with unsynchronized changes** — **Approved 2026-10-28; revised 2026-10-29
  (local-first alignment, ADR-026 amendment)**: if unsynchronized changes exist (pending, in
  progress or blocked — §Terms), sign-out shows their total count and offers **Sync now** (online),
  **Cancel**, **Sign out and keep on this device** (store becomes inactive and isolated; removable
  later via FR-017e) or **Delete and sign out** (destructive, second explicit confirmation). With
  no unsynchronized changes, sign-out asks **Sign out and keep on this device** or **Remove from
  this device and sign out** (nothing is lost either way; removal only on that explicit choice —
  final planning decisions 2026-10-29).
- **D3 — Session rejected by the server** — **Approved 2026-10-28; revised 2026-10-29 (ADR-026)**:
  not a sign-out. Sync pauses (`auth_required`); local data stays **usable** (the 2026-10-28 lock,
  Q3 → A, is superseded); unsynchronized changes stay on the device, bound to that account, and
  are never deleted automatically; signing in again as the same account resumes sync. Signing in
  as a different account makes the previous store inactive; it opens again only after its own
  account signs in.
- **D4 — Local data protection at rest** — **Approved 2026-10-28 (Option A)**: app-private
  storage protected by the operating system (app sandbox + device file-based encryption); local
  database excluded from cloud backup and device transfer (FR-029a); release builds verified
  non-debuggable (FR-029b); removal on the user's explicit sign-out choice (D2). No app-level database encryption and no new
  encryption dependency in this release. Known limitation: a rooted/compromised device can read the
  database. The existing session storage is unchanged; its limitations are documented separately
  (risk-assessment S7). *Rejected for now*: SQLCipher with a Keystore key (does not stop root,
  adds key-loss data-loss risk, new dependencies).
- **D5 — Offline duration** — **Approved 2026-10-28**: no app-imposed limit, subject to session
  security and server authorization; offline use continues while the stored session exists; the
  server decides when re-sign-in is needed (D3).
- **D6 — Governance** — **Text approved 2026-10-28 (Option A); applied 2026-10-28 (T001–T003)**: exact drafts in
  [governance-drafts.md](governance-drafts.md) — Constitution IX scoped approval, VIII and
  Architecture Layering rewording, version 1.2.0; ADR-004 superseded by ADR-022, ADR-005 amended,
  new ADR-022/023/024; architecture/security/testing docs. ADR-022 rev. 2 and the revised
  architecture item (two AsyncStorage keys) re-approved 2026-10-28 as draft content, then applied
  by user authorization (T001–T003). Implementation needs its own authorization.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After initialization, 100% of the supported actions (table above) complete offline;
  verified by the offline acceptance walkthrough.
- **SC-002**: A local save is visible in the affected list/details within 1 second on the reference
  emulator, online or offline.
- **SC-003**: 0 saved changes lost across 20 forced terminations during local saves and during
  synchronization (fault-injection tests + device check).
- **SC-004**: With the app in the foreground, pending changes start synchronizing within 10 seconds
  of connectivity returning, and 100 pending changes finish within 60 seconds on a normal connection.
- **SC-005**: 0 duplicate server effects across automated runs that drop every response once (create,
  edit, archive) and retry.
- **SC-006**: 100% of tested same-record sequences (create→edit→archive, edit→edit, edit→archive)
  end in the server state of the last change.
- **SC-007**: 0 cases in tests where a sync pause, validation rejection, conflict, failed
  upgrade, repeated Sync now at sign-out, or interrupted sign-out removes an unsynchronized change
  without the user's confirmation, and 0 cases where any synchronized change sends a field the user
  did not change in it.
- **SC-008**: 0 records of account A readable or sent while account B is signed in (automated
  isolation test + live server isolation suite).
- **SC-009**: Every sync state and blocked reason has Arabic and English copy and a screen-reader
  label (i18n parity test).
- **SC-010**: An interrupted initialization or upgrade recovers on the next open in 100% of
  fault-injection runs, without showing partial data as complete.

## Limitations (this release, approved)

- **Foreground-only synchronization** (Q5): nothing syncs while the app is closed or in the
  background; changes wait durably and sync on the next open. The pending indicator says so.
- **One active device per account** (D1): conflicts are detected and resolved by the user, never
  merged automatically.
- **OS-level protection only** (D4): a rooted or compromised device can read the local database;
  the existing session storage (AsyncStorage) has the same limitation and is unchanged.
- **RB-1a — Deletion started on this device** — **Resolved at planning level** (ADR-025 server
  protocol, 2026-10-28; local behavior revised by ADR-026, 2026-10-29): uncertain outcomes keep
  the data usable with sync paused and are reconciled; a confirmed deletion stops sync for good and
  lets the user keep or remove the data (FR-028–FR-028e). Implementation and runtime verification
  pending (gated tasks).
- **RB-1b — Account deleted elsewhere** (another device, support) — **Planning requirements
  defined 2026-10-29; still BLOCKS FINAL RELEASE until implemented and verified** (A12 #9, F15):
  this device has no deletion record and cannot prove the deletion, so the data stays usable with
  sync paused (`auth_required`) indefinitely and its unsynchronized changes can never be delivered.
  User-facing status: the sync-paused indicator explains that sign-in is needed to sync and that,
  if the account can no longer sign in, the data can be kept on this device or removed. Safe
  removal: user sign-out → Delete and sign out (second confirmation), or Sign out and keep → later
  "Remove saved data from another account" (FR-017e). Nothing is removed automatically.
- **IR-1 — Rediscovering stores if device-state keys are lost** — **Approach decided at planning
  level 2026-10-29; implementation and compatibility verification pending**: if
  `nuqta.lockedStores` or `nuqta.activeLocalAccount` is missing or corrupt, the index of account
  files is lost. Selected approach: `expo-file-system` (present as a dependency of `expo`; adding it
  as a direct dependency is gated task T068 — not installed, API compatibility unverified) lists the
  SQLite directory read-only (algorithm: data-model §3). Safety requirements: only names matching
  `nuqta-<uuid>.db` are considered; a file name never proves ownership; discovered files are never
  automatically opened, synced, reassigned or deleted; unknown or ambiguous files are preserved
  until ownership and safe handling are established; recovery never exposes one account's data to
  another; recovery and any later cleanup are crash-safe and repeatable. Ownership is established
  only when an account signs in and its store opens with a matching `meta.owner_user_id`.
  Unverified discovered files are not listed for removal in this release — no removal is claimed
  for them.
- **OQ-2 — Inactive data of a previous account (incl. a deleted account's kept data)** —
  **Resolved at planning level 2026-10-29** (user decision, ADR-026 amendment): signing in with
  another account keeps it inactive without a prior keep/remove question; the explicit, confirmed
  "Remove saved data from another account" action removes a selected inactive store crash-safely
  (FR-017e). Implementation and verification pending.
- **RET-1 — Deletion-record retention** — **Open (not release-blocking)**: no purge in this
  release; records hold no personal data. Purging later is safe for correctness (the app never
  treats a missing record as proof), but a device offline longer than the retention period would
  then stay in `deletion_pending` like RB-1b.
- **Local access without a valid session** — **accepted trade-off** (user decision 2026-10-29,
  ADR-026): whoever can open the app on an unlocked device can use the current local account's data
  even after the session was revoked or the account deleted. The device lock screen is the accepted
  primary protection, not a complete one; no app-level local lock is added. Continued local use
  never implies the remote account is valid. Accepted at planning level, not verified (risk S6).
- **False conflict after a lost response**: if this device's change landed but its answer was lost
  and another device then changed the record, the retry reports a conflict; Keep mine re-applies
  the same fields. No data is lost; the prompt is unnecessary.

## Assumptions

- Data volume per account is small (hundreds of persons/occasions), so a full refresh of both
  record types on open is acceptable for this release.
- Background synchronization is out of scope by decision (Clarification Q5), see §Limitations.
- Archive is the only delete (ADR-012, 003 Q1) and stays one-way; there is no hard delete to sync
  except account deletion.
- Server-assigned fields (created/updated timestamps) may differ from device values and the server
  values win after confirmation.
- Existing validation rules are identical on device and server; server rejections are therefore
  expected to be rare (schema drift, tampered data).
- The existing per-owner server authorization stays unchanged in meaning; added server columns/rules
  only support versioning and idempotency.
- Profile editing does not exist in the app; profile data is read-only and cached.
- Android is the reference platform (emulator `Nuqta_API_34`); the design must not preclude iOS.
- No dependency is installed, no build is run, and nothing is applied to DEV during specification
  and planning (user instruction 2026-10-28).
