# Feature Specification: Google Drive Backup and Restore

**Feature Branch**: `feature/013-drive-backup` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive). [User Story 8](#user-story-8---see-the-linked-account-and-sync-from-one-place-priority-p2), the Account screen's new header, was added the same day and is not yet tried on a phone.

**Input**: User description: "Write a retroactive Spec Kit spec for one shipped feature: Google Drive backup and restore, including the Google account chooser."

> **Retroactive spec.** The feature shipped before this document was written. It describes what the code does on `master` at `67be6de` (2027-01-01, app version 1.2.0), not what was planned. Every behaviour below was read in the code. Reasons come from commit messages, pull requests and ADRs, and are given only where one of them states the reason. The owner's answers of 2027-01-02 are in [Clarifications](#clarifications), and what is still unconfirmed is in [Open questions](#open-questions). Problems noticed while writing are in [Findings](#findings). Findings 1, 2, 5 and 6 were fixed afterwards in #218, and the requirements they touch now describe the fixed behaviour.

## Context

Nuqta keeps its records in one notebook on the phone, with no account and no server. A lost phone would mean a lost notebook, so the user can link a Google account and keep copies in their own Google Drive.

The feature replaced the earlier Supabase accounts and server sync (constitution 2.0.0, ADR-029). It is governed by constitution principles IV (Security by Default) and IX (Scope Discipline). Specs 001 to 007 and 012 still describe the removed sign-in and sync; they do not apply here.

**In scope**: linking, signing out, the Google account chooser, automatic and manual backup, restore, merge, conflicts between phones, backup warnings, restoring when the notebook does not open, and the Drive side of "Delete account".

**Out of scope**: the Excel import and export, the weekly backup reminder notification (PR #131, ADR-032) and app updates. They are mentioned only where they touch this feature.

### Pull requests covered

Commit `d854b17` (the `drive.file` scope, the visible `Nuqta` folder, backup health and its warning), `90487c4` (constitution 2.2.0) and `bde7234` (privacy text) went straight to `master` on 2026-12-17, with no pull request.

| PR               | Merged         | What it brought to this feature                                                                                                                    |
| ---------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| #208             | Not merged yet | The Account screen's new header (User Story 8)                                                                                                     |
| #39              | 2026-12-17     | On-device notebook with a Google Drive backup; the start of the feature                                                                            |
| #46              | 2026-12-17     | "Delete account", which also removes the Drive folder                                                                                              |
| #50, #52         | 2026-12-18     | The last-backup line in Settings, and its cloud icons                                                                                              |
| #61              | 2026-12-19     | No "no internet" warning on a working connection; retry on return                                                                                  |
| #66              | 2026-12-19     | Audit fixes: Google access revoked safely, long lists read fully, duplicate-folder warning, account kept in secure storage                         |
| #69              | 2026-12-20     | Honest error types, offline check, retry waits, 50 MiB limit, upload in parts, bad rows skipped, older backups upgraded, backup encryption removed |
| #70              | 2026-12-20     | A restore never ends on an empty notebook                                                                                                          |
| #72, #73         | 2026-12-20     | The conflict sheet with three choices and a hold to confirm                                                                                        |
| #75              | 2026-12-20     | Correct singular and plural on "Backup found"                                                                                                      |
| #91              | 2026-12-26     | App updates wait for a running backup; backups carrying triggers or views refused                                                                  |
| #95              | 2026-12-24     | Restored rows are checked against the app's limits                                                                                                 |
| #98              | 2026-12-24     | Backups always go to the linked account                                                                                                            |
| #100             | 2026-12-24     | Drive's clock orders backups; time limits; "sign in again"; checksum on download                                                                   |
| #103             | 2026-12-24     | Ways out when the notebook does not open                                                                                                           |
| #105             | 2026-12-24     | Notices that Drive lost the last backup. It also added "undo a restore for a week" and removed it again at the owner's request                     |
| #107, #126       | 2026-12-25, 26 | The Account screen and its sync card (replaced by User Story 8)                                                                                    |
| #117             | 2026-12-25     | The account row in Settings                                                                                                                        |
| #110             | 2026-12-25     | The account list shows every time an account is linked                                                                                             |
| #123             | 2026-12-26     | Google's newer account sheet                                                                                                                       |
| #124             | 2026-12-26     | Linking keeps a name the user typed                                                                                                                |
| #143, #144       | 2026-12-26     | The app does not restart under Google's screens                                                                                                    |
| #146, #147       | 2026-12-27     | The copy of a notebook that does not open is finished before the restore goes on                                                                   |
| #154, #155       | 2026-12-28     | One Google button; it opens Google's "Sign in with Google" window                                                                                  |
| #158, #159, #160 | 2026-12-28     | Download and device-id fixes; device transfer leaves the app's data behind                                                                         |
| #167, #171       | 2026-12-30     | The "Link account" line on Home                                                                                                                    |
| #180             | 2026-12-31     | The conflict sheet says what Drive's copy holds and warns before it is lost                                                                        |
| #201, #202       | 2027-01-01     | Notebook format 5 and 6, which are also the backup format                                                                                          |
| #205             | 2027-01-01     | ADR-029 records the decision                                                                                                                       |
| #218             | Not merged yet | Findings 1, 2, 5 and 6: backups of any size, retries on every return, the permission warning, and what "Delete account" leaves on Drive            |

The feature was released through #54 (1.0.0), #78 (1.0.1), #127 (1.1.0) and #177 (1.2.0). Pull requests that only moved files or changed shared styling (#41, #93, #163, #173, #185, #191, #192 and similar) are left out.

### Reasons found in the history

- **The user's own Drive, not a server.** The records are about other people, and the app should work with no account (ADR-029).
- **A visible `Nuqta` folder, not Drive's hidden app area.** The owner asked for it. Backups already in the hidden area were not moved (`90487c4`).
- **No encryption added by the app.** The key lived only on the phone, so a new phone, cleared data or "Delete account" could never restore, which is the point of a backup. Only test builds ever made encrypted backups (`b21a6d2`, `d762d4b`; owner, 2026-12-20).
- **An account chooser every time.** Without it, Google went back to the account used last, so after signing out there was no way to reach another one (#110).
- **One Google button.** Google's newer sheet could not add an account, and the second line under it often opened the same list as the button (#154).
- **No banner for being offline.** Being offline is normal for an offline-first app (#69).
- **The phone is erased only after Drive.** Erasing the phone while the backups stay on Drive is not what the user asked for (#46).
- **No undo after a restore.** The owner did not want a copy of the old notebook kept on the phone (`0bf1bcc`).

## Clarifications

### Session 2027-01-02

The owner reviewed this spec and answered its open questions. Where the history gives no reason for a behaviour, the answer confirms the behaviour and does not say why it was first built that way.

- Q: Is the "Sign in with Google" window (#155) final, or still a trial? → A: Final (FR-002).
- Q: Were the phone tests done? → A: On 1.2.0, linking a Google account and updating from 1.1.0 passed. Restore and merge on 1.2.0 are not confirmed (Open question 1).
- Q: Does signing out on one phone stop backups on another phone with the same account? → A: Not verified. It probably does; recorded as an assumption that needs a test with two phones (Open question 2).
- Q: Are 3 backups, 15 minutes between automatic backups, the 50 MiB limit and the warnings at 7 and 30 days right? → A: Owner decision: keep them (FR-012, FR-015, FR-035). Later the same day he dropped the 50 MiB limit: any backup the app makes must be restorable (FR-023).
- Q: Should a merge leave out the notebook's name and currency? → A: Owner decision: yes, as today (FR-033).
- Q: Should the user be able to restore an older backup? → A: Owner decision: no, only the newest with data, as today (FR-021).
- Q: What should "Delete account" do with the Drive backups (Finding 2)? → A: Owner decision: the app deletes them itself whenever an account is linked, as today. With no linked account it cannot reach them, so the sheet says that a backup on Drive stays there and how to delete it (FR-039).
- Q: Should the three backups be shared by all phones on the account? → A: Owner decision: yes, as today (FR-015).
- Findings 1, 2, 5 and 6 are to be fixed in a separate branch and pull request, which is #218. The other findings stay listed, with no fix planned.

### Session 2027-01-02, the Account screen's header

The owner chose from drawings of the Account screen, then asked for the header to be built.

- Q: Should syncing stay in a card of its own under the header? → A: No. Its content sits inside the header with no card, as one row at the bottom, not centred with the rest (FR-044, FR-045).
- Q: Where do the photo, the name and the email go? → A: Owner decision: the photo at the start, as on Settings, with the name over the email beside it, and no wordmark behind them (FR-044).
- Q: How is the step (sync) shown? → A: Owner decision: as a link in the colour of the primary button, not underlined (FR-045).
- Q: What goes in the space under the header? → A: Owner decision: nothing for now.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Link a Google account and be backed up (Priority: P1)

A user taps the Google button on the start screen, on Home's "Link account" line or on the Account screen. They choose an account in Google's window, allow Drive on Google's permission screen, and their notebook is backed up. From then on they do nothing.

**Why this priority**: Nothing else in the feature works without a linked account.

**Independent Test**: On a phone with records and an account whose Drive has no Nuqta backup, link the account. One backup file appears in a `Nuqta` folder in My Drive and the Account screen shows the last backup time.

**Acceptance Scenarios**:

1. **Given** the app is not linked, **When** the user taps the Google button, **Then** Google's sign-in window opens, where an account can be chosen or added, even when the phone has one account or was linked before.
2. **Given** Google's window cannot be shown, **When** the user taps the Google button, **Then** Android's account list opens instead.
3. **Given** the chooser is open, **When** the user closes it, **Then** nothing changes, no second chooser opens and no error shows.
4. **Given** an account was chosen, **When** the user allows the email and Drive on Google's single permission screen, **Then** the account is linked and, on a phone that already holds records, a first backup is made.
5. **Given** the permission screen, **When** the user leaves Drive unticked, **Then** the sign-in still completes, nothing is uploaded, the Account screen offers "Turn on", and nothing asks again by itself.
6. **Given** the notebook has no name, **When** the account is linked, **Then** the Google name fills it. A name the user typed stays; a name that came from the previous account is replaced.
7. **Given** an empty notebook and a Drive that already holds a backup with data, **When** the account is linked, **Then** nothing is uploaded and the backup is offered for restore.

---

### User Story 2 - Get the notebook back on a new phone (Priority: P1)

A user installs Nuqta on a new phone, taps "Continue with Google" on the start screen and sees the date of their backup and how many people, occasions and transactions it holds. They choose "Restore this backup" and the notebook opens.

**Why this priority**: This is the reason backups exist.

**Independent Test**: Back up on one phone, install on another, link the same account from the start screen and restore. Every person, occasion and transaction is there with the same balances.

**Acceptance Scenarios**:

1. **Given** the start screen and a Drive with a backup that holds data, **When** the user links their account, **Then** the newest such backup is shown with its date and counts, with "Restore this backup" and "Start without this backup".
2. **Given** a Drive with no backup, **When** the user links their account from the start screen, **Then** the app opens with the account linked.
3. **Given** the app was closed on "Backup found", **When** it is opened again, **Then** the backup is offered again without a Google screen.
4. **Given** a linked phone and a Drive backup this phone does not already hold, **When** the user taps Restore on the Account screen, **Then** a confirmation opens, warning about unsaved changes if there are any, and only then the phone's notebook is replaced.
5. **Given** the backup is damaged, or was made by a newer version of the app, **When** it is restored, **Then** it is refused with its own message and the phone's notebook stays as it was.
6. **Given** a backup from an older version of the app, **When** it is restored, **Then** a copy of it is upgraded on the phone and restored; the file on Drive does not change.
7. **Given** a backup with some rows the app cannot accept, **When** it is restored, **Then** the good rows are restored and Settings says how many were skipped.
8. **Given** the app is stopped in the middle of a restore, **When** it opens again, **Then** it opens either the old notebook or the restored one, never an empty or half-copied one.

---

### User Story 3 - Stay backed up without thinking about it (Priority: P1)

A linked user records transactions and leaves the app. The app backs up on the way out. When a backup fails for a reason that passes by itself, the app tries again when the user comes back.

**Why this priority**: A backup that depends on the user remembering is usually out of date when it is needed.

**Independent Test**: Link an account, add a transaction more than 15 minutes after the last backup, leave the app, and see a new file in the `Nuqta` folder.

**Acceptance Scenarios**:

1. **Given** unsaved changes and a last backup at least 15 minutes old, **When** the user leaves the app, **Then** a backup is uploaded.
2. **Given** nothing changed since the last backup, **When** the user leaves the app or taps "Sync", **Then** nothing is uploaded.
3. **Given** no connection, **When** the user leaves the app, **Then** no attempt is made and nothing is recorded as a failure.
4. **Given** no connection, **When** the user taps "Sync", **Then** the screen says there is no internet and no failure is recorded.
5. **Given** a backup that failed because of the connection or because Drive was busy, **When** the app is in front again, **Then** it tries once more at once, then after 1 minute, then after 5 minutes, then stops until the user comes back to the app again.
6. **Given** a fourth backup was uploaded and checked, **When** it is done, **Then** the three newest backups remain in the folder.
7. **Given** the notebook is empty and never held a record, **When** a backup is due, **Then** nothing is uploaded, so an empty copy never pushes out real ones.

---

### User Story 4 - Two phones, one account (Priority: P2)

A user has Nuqta on two phones with the same Google account. When the second phone finds a newer backup it has never seen, it stops backing up and asks what to do.

**Why this priority**: Fewer users meet it, but without it one phone would silently cover the other's records.

**Independent Test**: Back up different records from two phones linked to one account. The second phone shows the conflict sheet; "Merge both" leaves the records of both on the phone and on Drive.

**Acceptance Scenarios**:

1. **Given** Drive's newest backup came from another installation and this phone never took it in, **When** this phone tries to back up, **Then** nothing is uploaded and a sheet shows that copy's date and counts with three choices: "Merge both" (selected first), "Keep this device's copy" and "Restore the Drive backup".
2. **Given** the sheet is open, **When** the user confirms, **Then** the button must be held for 2 seconds.
3. **Given** "Keep this device's copy" is selected, **Then** a red line says Drive's copy will be lost for good.
4. **Given** "Merge both", **When** a record is in both copies, **Then** the one edited last is kept whole; on a tie this phone's is kept.
5. **Given** "Merge both", **When** a record was deleted in either copy, **Then** it stays deleted, even if the other copy edited it later.
6. **Given** the sheet is open, **When** the user taps "Later", **Then** it hides until the app is opened again, and automatic backups stay paused until the conflict is settled.

---

### User Story 5 - Know when backups are not working (Priority: P2)

A user whose backups stopped sees it on Home, in Settings and on the Account screen, with what to do about it.

**Why this priority**: A backup that fails in silence is worse than none, because the user trusts it.

**Independent Test**: Remove the app's Drive permission from the Google account, add a transaction and leave the app. Home shows a warning on the next open.

**Acceptance Scenarios**:

1. **Given** backups are failing, the phone holds unsaved data and the reason is not the connection, **When** Home opens, **Then** the app first tries again if the failure can pass by itself, and shows a warning only if it still fails.
2. **Given** the warning was shown, **When** backups keep failing, **Then** it returns only 7 and 30 days after the failures began.
3. **Given** the only problem is the connection, **Then** Home shows no warning.
4. **Given** the phone can no longer read which account was linked, **When** the app starts, **Then** Home asks the user to sign in again, at every start until they do.
5. **Given** Settings is open, **Then** the account row shows the last backup with a green cloud when all is saved, amber when something is not on Drive or rows were skipped, and red when the last backup failed.
6. **Given** the last backup was deleted from Drive, **When** the app next reads Drive, **Then** the phone's data counts as unsaved again.
7. **Given** Home's warning that Google's permission is missing, **When** the user taps it, **Then** the Account screen opens, where the button that turns backup on is.

---

### User Story 6 - Leave, or delete everything (Priority: P2)

A user signs out of Google and keeps the notebook, or deletes the account and removes both the notebook and the backups.

**Why this priority**: The user must be able to take back access and data at any time.

**Independent Test**: Sign out: the records stay on the phone and the files stay on Drive. Link again, then delete the account: the `Nuqta` folder is gone and the app opens on the start screen.

**Acceptance Scenarios**:

1. **Given** a linked account, **When** the user signs out and confirms, **Then** backups stop, the app gives up its Google access, and the notebook and the Drive backups stay.
2. **Given** no connection, **When** the user signs out, **Then** the phone is signed out all the same.
3. **Given** a linked account, **When** the user holds "Delete account" for 2 seconds, **Then** the app's `Nuqta` folders are deleted from Drive, Google access ends, and the phone keeps only the language and appearance settings.
4. **Given** Drive cannot be reached, **When** the user deletes the account, **Then** an error shows and nothing on the phone is erased.
5. **Given** no linked account, or one the phone can no longer read, **When** the user opens the "Delete account" sheet, **Then** it says that a backup on Google Drive, if there is one, stays there and that the account must be linked first to delete it. Confirming erases only the phone.
6. **Given** the sheet is open, **When** the user confirms and the linked account is no longer what the sheet was drawn for, **Then** nothing is deleted anywhere, an error shows and the sheet's text is corrected.

---

### User Story 7 - Recover when the notebook does not open (Priority: P3)

The notebook file on the phone is damaged or could not be upgraded. The user restores it from Drive without getting into the app first.

**Why this priority**: Rare, but the user has no other way in.

**Independent Test**: Replace the notebook file with an unreadable one on a debug build, open the app and restore from Drive.

**Acceptance Scenarios**:

1. **Given** the notebook does not open, **When** the app starts, **Then** the user can restore from Drive, save a copy of the file or contact support.
2. **Given** the user restores from Drive, **When** the backup takes the place of the notebook, **Then** the file that did not open is first copied and kept on the phone, until the account is deleted.
3. **Given** that copy cannot be written, **When** the user restores, **Then** the restore stops and the original file is untouched.

### User Story 8 - See the linked account and sync from one place (Priority: P2)

A linked user opens the Account screen. At the top they see whose account it is, when the last backup was and, when something needs doing, the one step to take, without looking further down.

**Why this priority**: It changes how the screen reads, not what is backed up.

**Independent Test**: With a linked account, open the Account screen, add a record, come back and tap the step shown in the header.

**Acceptance Scenarios**:

1. **Given** a linked account with everything saved, **When** the user opens the Account screen, **Then** the header shows the photo, the name, the email and the last backup, and no step.
2. **Given** data that is not on Drive yet, **When** the user opens the screen, **Then** "Sync" stands as a link at the other end of the last-backup row, and the header is as high as before.
3. **Given** the user taps the link, **When** the backup runs, **Then** it shows progress and takes no second press, and on success it goes away.
4. **Given** the last backup failed, **When** the user opens the screen, **Then** the reason shows in the header under the row and the link offers to try again.
5. **Given** no linked account, **When** the user opens the screen, **Then** the header has no backup row.

### Edge Cases

- **Empty backup on top**: an empty backup never hides an older one that holds data; restore takes the newest one with data.
- **Everything deleted by the user**: such a notebook is not "empty". It is backed up, so the deleted records leave Drive's newest copy too.
- **Same phone, app reinstalled**: the new installation has a new id, so an existing backup counts as another device's. This is why the conflict texts do not say "another device" (#180).
- **Two `Nuqta` folders**: the oldest is used and the Account screen warns until the extras are removed.
- **Folder deleted by the user**: it is created again at the next backup.
- **Wrong phone clock**: Drive's own time orders the backups. A last backup or a failure dated in the future does not stop automatic backups or warnings.
- **Upload damaged on the way**: the file's checksum is compared; the bad upload is removed and no older backup is deleted.
- **Download damaged on the way**: the checksum does not match, so the file is dropped and the user is told to try again.
- **A very large backup**: restored like any other; only the phone's free space limits it. The download may take as long as it needs while data keeps arriving, and stops after 2 minutes with none (#218).
- **Drive full, phone full, Drive busy, no connection, permission missing**: each has its own message.
- **Transaction whose occasion is missing from the backup**: it is kept without the occasion. A transaction whose person is missing is skipped.
- **Another Google account on the same phone**: its access is never used for the linked account's backup.
- **App update ready during a backup or under a Google screen**: the restart waits.
- **New phone set up by Android's device transfer**: the app's data is not carried over, so the new phone starts at the start screen and restores from Drive.

## Requirements _(mandatory)_

### Functional Requirements

**Linking and the account chooser**

- **FR-001**: The app MUST be fully usable with no Google account; linking is always the user's choice.
- **FR-002**: The app MUST show an account chooser every time an account is linked. It MUST open Google's "Sign in with Google" window, and Android's account list only when that window cannot be shown.
- **FR-003**: Closing the chooser or the permission screen while linking MUST count as a cancel: no change and no error message.
- **FR-004**: The app MUST request only access to the files it creates in Drive (`drive.file`), the email, and the name and photo. Automatic backups MUST NOT open any Google screen.
- **FR-005**: The app MUST ask for the email and Drive on one permission screen. Without Drive the sign-in MUST still complete, and the app MUST offer to turn Drive on without asking again by itself.
- **FR-006**: Every Drive request MUST use the linked account. Access belonging to another account on the phone MUST NOT be used.
- **FR-007**: The chooser MUST NOT show when asking for a missing permission, backing up, restoring from a linked account or signing out.
- **FR-008**: Linking MUST fill an empty notebook name from Google, MAY replace the name that came from the previous account, and MUST NOT replace a name the user typed.
- **FR-009**: Home MUST offer linking in one line once the notebook has transactions and no account is linked. Closing it MUST hide it for 30 days; closing it a second time MUST hide it for good.

**Backup**

- **FR-010**: A backup MUST be a full copy of the notebook, stored as a new file in a folder named `Nuqta` in the user's My Drive, with no encryption added by the app.
- **FR-011**: Each backup MUST carry its format version, app version, creation time, the installation's random id, and the number of people, occasions, transactions and deleted records.
- **FR-012**: The app MUST back up automatically when the user leaves it, if an account is linked, something changed, no conflict is waiting, and the last backup is at least 15 minutes old.
- **FR-013**: The user MUST be able to back up by hand when something is unsaved.
- **FR-014**: The app MUST NOT upload a notebook that never held a record. Except for "Keep this device's copy", it MUST NOT upload when nothing changed.
- **FR-015**: After a checked upload the app MUST keep the three newest backups in the folder, counting all devices together, and delete the rest. It MUST NOT delete the one just uploaded.
- **FR-016**: The app MUST compare each upload with Drive's checksum, and MUST remove a damaged upload without deleting any older backup.
- **FR-017**: With no connection, an automatic backup MUST be skipped without recording a failure, and an action the user started MUST say there is no internet.
- **FR-018**: A failure caused by the connection, by Drive being busy or by Google's services being unavailable MUST be retried when the app returns to the front, then after 1 and 5 minutes. Every return to the app MUST start this over. Other failures MUST NOT be retried by themselves.
- **FR-019**: Backup, restore, merge, linking, signing out and deleting the account MUST run one at a time, and an app update MUST NOT restart the app during a backup.
- **FR-020**: When Drive no longer holds this phone's last backup, the app MUST count the data as unsaved again.

**Restore**

- **FR-021**: Restore MUST use Drive's newest backup that holds data, and the Account screen MUST offer it only when this phone does not already hold Drive's newest copy.
- **FR-022**: Before restoring from the Account screen the user MUST confirm, and MUST be warned when the phone has unsaved changes.
- **FR-023**: A backup MUST be checked before it touches the notebook: its version is read from the file and its integrity is verified. One that is damaged, made by a newer app, or carrying database code (triggers or views) MUST be refused. A backup MUST NOT be refused for its size: any backup the app saved can be restored.
- **FR-024**: A backup from an older version MUST be upgraded in a copy on the phone. The file on Drive MUST NOT change.
- **FR-025**: Rows that break the app's limits, and transactions with no person, MUST be left out, counted and shown in Settings. A transaction whose occasion is missing MUST be kept without it.
- **FR-026**: A restore that fails or is interrupted MUST leave either the old notebook or the complete restored one.
- **FR-027**: After a restore the phone MUST count as in sync with that backup.

**Conflict and merge**

- **FR-028**: When Drive's newest backup came from another installation and was never taken in here, the app MUST upload nothing and MUST ask the user.
- **FR-029**: The user MUST be able to merge both copies, keep this phone's copy, restore Drive's copy, or decide later. The first three need a 2-second hold.
- **FR-030**: The app MUST show the date and counts of Drive's copy, and warn in red when "Keep this device's copy" is selected.
- **FR-031**: A merge MUST keep whole records: the newest edit wins, this phone's wins a tie, and a deletion in either copy wins over any edit. The merge MUST be applied whole or not at all.
- **FR-032**: After a merge the result MUST be backed up, unless this phone ends up holding exactly what Drive has.
- **FR-033**: The merge MUST NOT change the notebook's name or currency.

**Status and warnings**

- **FR-034**: Settings MUST show when the last backup was and whether anything is unsaved, failed or skipped. The Account screen MUST offer the one action needed now: sync, try again, turn on, or merge.
- **FR-035**: Home MUST warn when backups start failing and again after 7 and 30 days, only while the phone holds unsaved data, and never because of the connection. A warning that needs Google (the Drive permission, or a new sign-in) MUST open the Account screen.
- **FR-036**: When the linked account cannot be read from the phone's secure storage, the app MUST ask the user to sign in again and MUST NOT overwrite what is stored.
- **FR-037**: An unexpected failure MUST be reported as an error with no record contents. Skipped rows MUST be reported as counts only. Expected failures MUST NOT be reported. (Finding 8 lists an exception.)

**Signing out, deleting and recovering**

- **FR-038**: Signing out MUST end the link on the phone even with no connection, MUST ask Google to revoke access when it can, and MUST leave the notebook and the Drive backups in place.
- **FR-039**: "Delete account" on a linked phone MUST delete every `Nuqta` folder the app made, including ones in Drive's bin, before erasing the phone. If that fails, the phone MUST be left as it was. With no linked account, or one that cannot be read, it MUST erase only the phone, and the sheet MUST say beforehand that a backup on Drive stays there. It MUST NOT delete anything when the sheet said otherwise than what it is about to do.
- **FR-040**: "Delete account" MUST erase the notebook, its copies, the linked account and every setting except language and appearance.
- **FR-041**: When the notebook does not open, the app MUST offer a restore from Drive and MUST first keep a copy of the file that does not open.

**Privacy**

- **FR-042**: Google access tokens MUST stay in memory. The linked account and Drive ids MUST be kept in the phone's secure storage, outside the notebook.
- **FR-043**: The app MUST NOT share a backup or write one anywhere but the user's own Drive.

**The Account screen's header** (added 2027-01-02)

- **FR-044**: The Account screen MUST show, in one header: the Google photo at the start (the right in Arabic), the name over the email beside it, and syncing as the last row. It MUST NOT put syncing in a card of its own, or the wordmark behind the account.
- **FR-045**: The row MUST show the backup's state icon and when the last backup was. The one step needed now (FR-034) MUST stand at the other end of the same row, as a link in the colour of the primary button, without an underline.
- **FR-046**: The header MUST be the same height with the link as without it. Only a reason or a warning (FR-047) adds lines.
- **FR-047**: The reason for a failure, and the warning about two `Nuqta` folders, MUST stay inside the header, under the row.
- **FR-048**: While a step runs, the link MUST show progress and MUST NOT take a second press.
- **FR-049**: The row's title, "Sync", is not drawn, but a screen reader MUST still say it with the last backup and, when everything is saved, that it is synced.

### Key Entities

- **Notebook**: the one store of people, occasions and transactions on the phone, with its name, currency and marks of deleted records.
- **Backup**: one full copy of the notebook on Drive, with its description (FR-011). Its format version is the notebook's version, 6 today.
- **Nuqta folder**: the one visible folder in My Drive that holds the backups of every phone linked to the account.
- **Linked account**: the Google email, name and photo this phone backs up to.
- **Installation id**: a random id made at install, used only to tell whose backup is on Drive.
- **Backup state**: this phone's last backup, last failure and its start, warnings already shown, waiting conflict and skipped rows. It stays outside the notebook, because a restore replaces the notebook with another phone's.
- **Conflict**: Drive's newest copy that this phone never took in, with its date and counts.

## Success Criteria _(mandatory)_

These are written from the behaviour in the code, so that a later check has something to measure. They were not set as targets when the feature was built, and no measurements were found.

### Measurable Outcomes

- **SC-001**: A user with a backup can go from the start screen on a new phone to their restored notebook in one sign-in and one choice.
- **SC-002**: After a restore of a valid backup, all people, occasions, transactions and balances match the phone that made it.
- **SC-003**: No failed, refused or interrupted restore leaves the user with an empty notebook or loses the one they had.
- **SC-004**: When a linked user leaves the app with a working connection, Drive permission and no waiting conflict, every change more than 15 minutes old reaches Drive.
- **SC-005**: A phone that finds another phone's newer backup, one it never took in, uploads nothing until the user has chosen. (Finding 3 is the known gap.)
- **SC-006**: A user with no connection sees no warning on Home and no recorded failure.
- **SC-007**: After "Delete account" succeeds on a linked phone, no Nuqta backup is left in that Drive.

- **SC-008**: On a 360 × 800 dp phone at the normal text size, a linked user sees the account, the last backup and the step needed without scrolling.
- **SC-009**: The header does not change height when a backup succeeds or when new data makes one needed.

## Assumptions

- The phone has Google Play Services. Without them linking fails, and the rest of the app still works.
- Nuqta's Google Cloud project keeps its web client ID, which the sign-in window needs. It is left from the earlier Supabase sign-in.
- The feature is Android only, like the app.
- Anyone who can open the user's Google Drive can read the backups, because the app does not encrypt them.
- Signing out on one phone probably also stops backups on another phone linked to the same account, because it revokes the app's access at Google. This is not verified and needs a test with two phones.
- A user normally has one active phone. Two phones are supported by asking, not by live sync.
- Backups in Drive's hidden app area, made by trial builds before 2026-12-17, are not read.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). Two things still need a phone:

1. **Do restore and merge work on 1.2.0?** Not confirmed on a phone. Automated tests cover both, but not with the real Google Drive.
2. **Does signing out on one phone stop backups on another with the same account?** Probably, but not verified. It needs two phones linked to one account.

## Findings

Found by reading the code, not by running the app. Ordered by how much they could hurt the user. Findings 1, 2, 5 and 6 were fixed in #218; the others stay listed, with no fix planned. The file and line numbers are those of `67be6de`.

1. **Fixed in #218. A backup over 50 MiB can be saved but not restored.** Nothing checks the size on upload, while the download refuses it and reports it as damaged (`src/services/backup/driveClient.ts:20`, `:425`). A notebook that large is unlikely, but the user would learn of it only when restoring. The 5-minute limit on a whole download did the same to a smaller backup on a slow connection.
2. **Fixed in #218. "Delete account" can leave the backups on Drive without saying so.** When the phone cannot read its linked account, the account counts as not linked, so only the phone is erased and the sheet shows the phone-only text (`src/services/backup/backupService.ts:446`, `src/app/(app)/(tabs)/settings.tsx:269`).
3. **Two phones backing up at the same moment can miss the conflict.** Drive is read first and the upload follows, with nothing to stop another upload in between (`backupService.ts:299` to `:313`). Both files are kept, and the phone whose copy is no longer on top is asked at its next backup.
4. **Restore and merge may use a different backup from the one shown.** Both take Drive's newest at that moment, not the file whose date and counts the user saw (`backupService.ts:677`, `:730`).
5. **Fixed in #218. The permission warning leads to the wrong place.** Home says "Tap to turn it on" but opens Settings, where nothing turns it on; the button is on the Account screen, one more tap away (`src/features/backup/BackupWarning.tsx:110`).
6. **Fixed in #218. Retries do not start again when the user comes back.** After three failed retries the app stops. The code's comments say that coming back restarts them, but only a successful backup, a retry that finds the phone offline, or a restart of the app does (`backupService.ts:504`, `:566`). Automatic backups on leaving the app still run. Fixing it showed a second fault on Home: with a waiting conflict or an unreadable account on top of an earlier failure, the retry that could do nothing was scheduled again at once, without end.
7. **The skipped-rows note hides the last backup date for too long.** Later backups do not clear it, so Settings keeps showing it until the next merge, restore or sign-in (`backupNote.ts:49`, `backupService.ts:239`). The Account screen does not show it at all.
8. **Some unexpected failures are not reported.** In `linkDrive` and `enableDrive` the Google part runs outside the code that reports errors, unlike the start screen's linking (`backupService.ts:359`, `:378`).
9. **The red "lost for good" line can be stronger than the truth.** After "Keep this device's copy", the other copy stays on Drive until newer backups push it out, although the app gives no way to restore it.
10. **The privacy policy is slightly out of date.** It names a "Back up your data" button that is now "Sync", and its list of details stored with a backup leaves out the number of deleted records (`src/features/settings/privacyPolicy.ts:78`, `:79`, `:254`, `:255`).
11. **The constitution's merge rule is narrower than the code.** Principle IX says the newest `updated_at` wins. In the code a deletion wins even over a newer edit, which fits ADR-033 but is not written in the constitution.
12. **A newer backup is refused only after a full download.** Its version is stored with the file on Drive but is not checked before downloading.
13. **Leftovers.** `backupStatusText` and its `status.*` texts are used only by tests, and the `warning.offline` and `errors.cancelled` texts are never shown. (The wrong comment in `BackupWarning.tsx:35` was corrected in #218.)
