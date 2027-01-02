---
description: 'Task list for 013 Google Drive Backup and Restore (retroactive)'
---

# Tasks: Google Drive Backup and Restore

**Input**: [spec.md](spec.md) and [plan.md](plan.md)

> **Retroactive task list.** Tasks T001 to T034 describe work that is already on `master` at `67be6de`. They are grouped by user story, not in the order the work was done. `[X]` means the code exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. Open: T035 to T038, for a separate branch, and T044, a phone check of the update of 2027-01-02.

**Tests**: The test files named here exist. They were not run while writing this list.

**Update 2027-01-02**: T035 to T038, which the note above calls open, were done afterwards in #218, with their tests run. They are not yet tried on a phone.

## Format: `[ID] [Story] Description (pull requests)`

The stories are the spec's: US1 link, US2 restore, US3 automatic backup, US4 conflict and merge, US5 warnings, US6 sign out and delete, US7 recovery, US8 the Account screen's header.

---

## Phase 1: Setup

- [x] T001 Native Google module in `modules/google-auth/`: consent, silent token, account list, sign-in window and sign-out (#39, #98, #110, #123, #155)
- [x] T002 Keep the app's data out of Android's device transfer in `plugins/withDataExtractionRules.js` (file from before this feature; extended in #159)

---

## Phase 2: Foundational

**Purpose**: The parts every story uses.

- [x] T003 Error codes and their texts in `src/services/backup/errors.ts`, with only real network failures counted as offline (#39, #69)
- [x] T004 Device state in `src/services/backup/deviceState.ts`: account and Drive ids in SecureStore, the rest in AsyncStorage, a stable installation id, and "sign in again" when the account cannot be read (#39, #66, #100, #160)
- [x] T005 Scopes, accounts and in-memory tokens in `src/services/backup/googleAuth.ts` (#39, `d854b17`, #98)
- [x] T006 Drive client in `src/services/backup/driveClient.ts`: one `Nuqta` folder, lists read to the end, upload in parts, 50 MiB download limit (removed in T035), time limits and checksums (#39, `d854b17`, #66, #69, #100, #159)
- [x] T007 Snapshot, staging and checks in `src/services/backup/storeFiles.ts` and `src/services/db/dbFiles.ts` (#39, #69, #91, #95)
- [x] T008 One backup action at a time in `src/services/backup/backupQueue.ts`, with app updates waiting for it (#39, #91)
- [x] T009 Network state without a request in `src/services/backup/connectivity.ts` (#69)
- [x] T010 Queries and actions for the screens in `src/features/backup/useBackup.ts` (#39)
- [x] T011 Tests: `tests/unit/backup/errors.test.ts`, `deviceState.test.ts`, `googleAuth.test.ts`, `driveClient.test.ts`, `backupQueue.test.ts`

---

## Phase 3: User Story 1 - Link a Google account and be backed up (Priority: P1)

- [x] T012 [US1] Link, then back up or offer the backup found: `linkDrive` and `enableDrive` in `src/services/backup/backupService.ts` (#39, `d854b17`)
- [x] T013 [US1] One Google button that opens Google's window, with Android's account list behind it: `src/features/backup/GoogleButton.tsx`, `googleAuth.ts` (#110, #123, #154, #155)
- [x] T014 [US1] Keep a name the user typed: `keepGoogleName` in `backupService.ts` (#124)
- [x] T015 [US1] Account screen `src/app/(app)/backup.tsx` with `AccountHeroCard.tsx` and `SyncCard.tsx` (#39, #107, #126). T040 replaced the card
- [x] T016 [US1] Home's "Link account" line: `LinkAccountCard.tsx`, `useLinkStripClose.ts` (#167, #171)
- [x] T017 [US1] No app restart under Google's screens: `src/lib/systemScreen.ts` (#143, #144)
- [x] T018 [US1] Tests: `tests/integration/backup/backup-screen.test.tsx`, `tests/integration/home/get-started.test.tsx`

---

## Phase 4: User Story 2 - Get the notebook back on a new phone (Priority: P1)

- [x] T019 [US2] Start screen with "Backup found", offered again after a stop: `src/app/start.tsx`, `linkForRestore` and `findStartBackup` (#39, #69, #75)
- [x] T020 [US2] Restore the newest backup with data and swap the files safely: `restoreLatest`, `replaceWithIncoming`, `finishPendingSwap` (#39, #70)
- [x] T021 [US2] Upgrade older backups in a copy and drop bad rows: `storeFiles.ts` (#69, #95, #100)
- [x] T022 [US2] Tests: `tests/integration/start/start-screen.test.tsx`, restore cases in `tests/unit/backup/backupService.test.ts`

---

## Phase 5: User Story 3 - Stay backed up without thinking about it (Priority: P1)

- [x] T023 [US3] Automatic backup on leaving the app and manual backup, keeping the newest three: `autoBackupIfDue`, `backupNow`, `upload` (#39, #69, #100)
- [x] T024 [US3] Retry on return, then after 1 and 5 minutes: `retryFailedBackup` and `BackupWarning.tsx` (#61, #69, #91)
- [x] T025 [US3] Notice that Drive lost the last backup: `forgetLostBackup` (#105)
- [x] T026 [US3] Tests: automatic backup, retry and lost-backup cases in `tests/unit/backup/backupService.test.ts`

---

## Phase 6: User Story 4 - Two phones, one account (Priority: P2)

- [x] T027 [US4] Detect the conflict, merge, or keep this phone's copy: `driveStatus`, `mergeWithLatest`, `keepThisDevice`, `mergeIncoming` (#39, #69)
- [x] T028 [US4] Conflict sheet with counts, a loss warning and a hold to confirm: `src/features/backup/ConflictSheet.tsx` (#72, #73, #180)
- [x] T029 [US4] Tests: `tests/unit/backup/conflictSheet.test.tsx`, merge cases in `backupService.test.ts`

---

## Phase 7: User Story 5 - Know when backups are not working (Priority: P2)

- [x] T030 [US5] Backup health and Home's warning at 0, 7 and 30 days: `backupHealth.ts`, `BackupWarning.tsx` (`d854b17`, #61, #69)
- [x] T031 [US5] Last backup in the Settings account row: `backupNote.ts`, `src/features/settings/SettingsHero.tsx` (#50, #52, #117)
- [x] T032 [US5] Tests: `tests/integration/home/backup-warning.test.tsx`, `tests/unit/backup/backupNote.test.ts`, `backupStatusText.test.ts`, `tests/integration/settings/settings-screen.test.tsx`

---

## Phase 8: User Story 6 - Leave, or delete everything (Priority: P2)

- [x] T033 [US6] Sign out, and delete Drive before the phone: `unlinkDrive`, `deleteAccount`, `src/services/backup/eraseDevice.ts` (#39, #46, #66), with tests in `backupService.test.ts` and `googleAuth.test.ts`

---

## Phase 9: User Story 7 - Recover when the notebook does not open (Priority: P3)

- [x] T034 [US7] Restore, save a copy or contact support, keeping the file that did not open: `src/features/startup/RecoveryActions.tsx`, `keepBrokenStore` in `dbFiles.ts` (#103, #146, #147), with tests in `tests/integration/start/store-status.test.tsx`

---

## What was tried on a phone

From the owner, 2027-01-02, for version 1.2.0:

| Behaviour                                         | Status                         |
| ------------------------------------------------- | ------------------------------ |
| Linking a Google account                          | Passed                         |
| Updating from 1.1.0                               | Passed                         |
| Restore                                           | Not confirmed                  |
| Merge                                             | Not confirmed                  |
| Signing out on one phone stops backups on another | Not verified; needs two phones |
| The fixes of #218                                 | Not tried                      |

---

## Follow-up: separate branch and pull request

Done in #218, not on `feature/013-drive-backup`. The numbers are those of the spec's [Findings](spec.md#findings), which give the details.

- [x] T035 Finding 1 (FR-023): a backup of any size can be restored, and a download is limited by silence, not by its length (`src/services/backup/driveClient.ts`, `src/lib/timeout.ts`), with tests in `tests/unit/backup/driveClient.test.ts`
- [x] T036 Finding 2 (FR-039): with no linked account, or one that cannot be read, the "Delete account" sheet says that a backup on Drive stays there, and nothing is deleted when the sheet is out of date (`src/services/backup/backupService.ts`, `src/features/backup/useBackup.ts`, `src/app/(app)/(tabs)/settings.tsx`, `settings.json` in both languages), with tests in `backupService.test.ts` and `tests/integration/settings/settings-screen.test.tsx`
- [x] T037 Finding 5 (FR-035): Home's permission warning opens the Account screen, where the button is (`src/features/backup/BackupWarning.tsx`), with tests in `tests/integration/home/backup-warning.test.tsx`
- [x] T038 Finding 6 (FR-018): retries start again each time the user comes back (`retryOnReturn` in `src/services/backup/backupService.ts`, `useBackup.ts`, `BackupWarning.tsx`), with tests in `backupService.test.ts`, `backup-warning.test.tsx` and `tests/integration/backup/auto-backup.test.tsx`

Findings 3, 4 and 7 to 13 stay listed in the spec, with no fix planned.

## Phase 10: User Story 8 - See the linked account and sync from one place (Priority: P2)

Added 2027-01-02. **Independent test**: see [User Story 8](spec.md).

- [x] T039 [US8] Add the `link` variant in `src/components/Button.tsx` (FR-045, FR-048) (#208)
- [x] T040 [US8] Replace the sync card with `src/features/backup/SyncRow.tsx` (FR-045 to FR-049) (#208)
- [x] T041 [US8] Lay out the header in `src/features/backup/AccountHeroCard.tsx` and pass it the row from `src/app/(app)/backup.tsx` (FR-044) (#208)
- [x] T042 [US8] Cover the row, the link and the header in `tests/integration/backup/backup-screen.test.tsx` (#208)
- [x] T043 [P] [US8] Update `specs/DESIGN.md` §36 (#208)
- [ ] T044 [US8] Check it on a phone, as in [plan.md](plan.md) under "How to check" (SC-008, SC-009)

---

## Dependencies

T001 to T034 and T039 to T043 are done. T035 to T038 do not depend on each other. T044 needs T039 to T042.
