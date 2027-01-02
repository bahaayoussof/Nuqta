# Implementation Plan: Google Drive Backup and Restore

**Branch**: `feature/013-drive-backup` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/013-drive-backup/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `67be6de`, not work to be done. The follow-up at the end was done afterwards (#218), and the flows, limits and errors below describe the code after it.

## Summary

The notebook is one SQLite file. A backup is a clean copy of that file, uploaded to a visible `Nuqta` folder in the user's Drive. A restore downloads a copy, checks it beside the live file and swaps the two. A merge copies records from the checked copy into the live notebook in one transaction. There is no server: the phone talks to Google directly, through a small native module for sign-in and plain HTTPS requests to the Drive API.

| Topic                | How it works today                                                                                                                                  | Where                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Account chooser      | Credential Manager's "Sign in with Google" window; Android's account list when the window cannot show. Only the chosen email leaves the native code | `NuqtaGoogleAuthModule.kt`, `googleAuth.ts` |
| Permission           | One Google consent screen for the chosen email: `drive.file`, `userinfo.email`, `userinfo.profile`. Silent requests leave out the profile           | `googleAuth.ts`                             |
| Access token         | Asked from Google Play Services for the linked account by name; kept in memory                                                                      | `googleAuth.ts`                             |
| Copy of the notebook | `VACUUM INTO` a snapshot file, deleted after the upload                                                                                             | `storeFiles.ts`                             |
| Upload               | Drive resumable upload in 256 KiB parts, then a checksum comparison                                                                                 | `driveClient.ts`, `backupService.ts`        |
| Download             | To a file, of any size, with a checksum comparison                                                                                                  | `driveClient.ts`                            |
| Checks before use    | Version read from the file's bytes, triggers and views refused, `integrity_check`, upgrade of the copy, bad rows dropped                            | `storeFiles.ts`, `dbFiles.ts`               |
| Swap                 | The new file is moved to `nuqta.db.next`, which is the point of no return; an interrupted swap is finished at the next open                         | `dbFiles.ts`, `localStore.ts`               |
| Conflict             | Drive's newest file is not the one this phone last took in, and carries another installation id                                                     | `backupService.ts`                          |
| Order of work        | One queue runs every backup action, one at a time. App updates wait for it                                                                          | `backupQueue.ts`                            |
| When it runs         | On leaving the app (backup) and on coming back (retry). Nothing is scheduled in the background                                                      | `useBackup.ts`                              |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58; Kotlin for the native module

**Primary Dependencies**: expo-sqlite, expo-file-system, expo-secure-store, AsyncStorage, TanStack Query 5, Zustand 4. Native: `play-services-auth` 21.4.0, `androidx.credentials` 1.6.0, `googleid` 1.1.1. The Drive API is called over HTTPS with no Google client library.

**Storage**:

| What                                                         | Where                                                                                     |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Notebook                                                     | SQLite, `nuqta.db`, schema 6, which is also the backup format                             |
| Backups                                                      | `nuqta-<time>.db` in the `Nuqta` folder on Drive, described in the file's `appProperties` |
| Linked email, name and photo, last synced file id, folder id | SecureStore (Android Keystore)                                                            |
| Times, errors, waiting conflict, skipped rows                | AsyncStorage                                                                              |
| Installation id                                              | SecureStore, with a copy in AsyncStorage                                                  |

**Testing**: Jest. Backup tests run on real SQLite through `tests/helpers/localStoreHarness.ts`, with fakes for Google and Drive. The Kotlin module has no automated tests.

**Target Platform**: Android with Google Play Services; Arabic (RTL) and English; light and dark

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`, with local native modules in `modules/`)

**Performance Goals**: No target was recorded. The upload and download keep the file out of memory.

**Constraints**:

- The app works fully offline. Being offline is never recorded as a failed backup by an automatic run.
- Time limits: 30 seconds for a request, 60 seconds for an upload part. A download has no limit on the whole: it ends after 2 minutes with no data.
- Errors and reports carry codes and counts, never record contents.
- The web client ID of the earlier Supabase sign-in must stay in the Google Cloud project.
- Changing the native module needs a new APK. The TypeScript side can go out as an OTA update.

**Scale/Scope**: 10 service files, 14 feature files, 1 native module, 2 screens of its own (start and Account), and parts of Home, Settings and the screen for a notebook that does not open

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact._

| Principle               | Status                | Notes                                                                                                                                           |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 013 records it afterwards.                                                              |
| II. Simplicity          | Met                   | No server and no Drive library; the backup is the notebook file itself.                                                                         |
| III. Domain Correctness | Met                   | Records are copied whole; balances are always worked out from transactions.                                                                     |
| IV. Security            | Met                   | Only the three allowed scopes, one visible folder, tokens in memory, and checks before a backup touches the notebook.                           |
| V. Design System        | Met                   | Shared `BottomSheet`, `Button`, `RowCard`, `Icon` and `IconWords`.                                                                              |
| VI. Arabic/RTL          | Met                   | Texts are in `ar/backup.json` and `en/backup.json`.                                                                                             |
| VII. Tests              | Met                   | Service, Drive client, sign-in, device state and the main screens are tested. What was tried on a phone is in the spec's Clarifications.        |
| VIII. Boundaries        | One known exception   | `src/app/start.tsx` uses the store directly. `.claude/rules/architecture.md` already names it as not to be copied.                              |
| IX. Scope               | Met, wording differs  | Whole-record merge, no background schedule, no encryption. A deletion wins over a newer edit, which the constitution does not say (Finding 11). |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                                             |

## Project Structure

### Documentation (this feature)

```text
specs/013-drive-backup/
├── spec.md
├── plan.md      # this file
├── checklists/requirements.md   # the check of the update of 2027-01-02
└── tasks.md
```

`research.md`, `data-model.md`, `contracts/` and `quickstart.md` were not written. The reasons are in the spec, and the storage and error rules are in this plan.

### Source Code (repository root)

```text
modules/google-auth/             # native sign-in: window, account list, consent, silent token, sign-out
plugins/withDataExtractionRules.js   # keeps the app's data out of Android's device transfer

src/services/backup/
├── backupService.ts             # every action: link, back up, retry, restore, merge, sign out, delete
├── backupQueue.ts               # one action at a time; updates wait for it
├── driveClient.ts               # Drive API: folder, list, upload, download, remove
├── googleAuth.ts                # scopes, accounts and tokens over the native module
├── storeFiles.ts                # snapshot, staging and checks, swap, merge
├── deviceState.ts               # what this phone knows about its account and backups
├── backupHealth.ts              # healthy, failing, needs permission; when Home warns
├── connectivity.ts              # the phone's network state, without a request
├── eraseDevice.ts               # "Delete account" on the phone
└── errors.ts                    # error codes and the text each one shows

src/services/db/                 # dbFiles.ts, localStore.ts, schema.ts: the notebook file itself
src/lib/                         # systemScreen.ts (no restart under Google's screens), timeout.ts

src/features/backup/
├── useBackup.ts                 # queries, actions, automatic backup, conflict sheet state
├── ConflictSheet.tsx            # merge, keep this phone's, restore, later
├── BackupWarning.tsx            # Home's warning and the retry timer
├── LinkAccountCard.tsx, useLinkStripClose.ts   # Home's "Link account" line
├── AccountHeroCard.tsx, FadedAvatar.tsx, SyncRow.tsx      # Account screen
├── GoogleButton.tsx, GoogleLogo.tsx
└── backupNote.ts, backupCloud.ts, backupStatusText.ts, foundBackup.ts   # words and icons

src/features/startup/RecoveryActions.tsx   # when the notebook does not open
src/features/settings/SettingsHero.tsx     # the account row in Settings
src/app/start.tsx                          # first run
src/app/(app)/backup.tsx                   # Account screen
src/app/(app)/_layout.tsx                  # automatic backup and the conflict sheet, on every screen
src/i18n/locales/{ar,en}/backup.json

tests/unit/backup/               # 9 files
tests/integration/               # backup/backup-screen, home/backup-warning, home/get-started,
                                 # start/start-screen, start/store-status, settings/settings-screen
```

**Structure Decision**: The existing layers. Screens use `src/features/backup/useBackup.ts`, which calls `backupService.ts`. Only `src/services/backup/` talks to Drive or the Google module.

## How the main flows run

**Back up** (`backupUnlessConflict`): stop if the notebook is empty → stop if offline → list Drive → stop and record a conflict if another phone's backup is on top → stop if nothing changed → snapshot → upload → compare checksums → record success → delete backups beyond the newest three.

**Restore** (`restoreLatest`): newest backup with data → download → check and upgrade the copy → drop bad rows → swap the files → fill an empty name from Google → mark the phone as in sync.

**Merge** (`mergeWithLatest`): the same download and checks → merge in one transaction → upload the result, or only mark the phone as in sync when neither side had anything new.

**Delete account** (`deleteAccount`): check that the linked account is still what the sheet told the user → delete the Drive folders → end Google access → erase the phone. An error at any step stops the rest. With no linked account, or one that cannot be read, the middle two steps are left out, and the sheet says so beforehand.

### Errors

| Kind                          | Codes                                                                         | What happens                                            |
| ----------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------- |
| Passes by itself              | `offline`, `unavailable`, `busy`                                              | Tried again on every return, then after 1 and 5 minutes |
| Needs the user                | `permission`, `reconsent`, `drive_full`, `storage_full`                       | Shown, never retried by itself                          |
| The backup cannot be used     | `corrupt`, `newer_schema`, `not_found`, `orphaned_references`, `invalid_data` | Shown; the notebook is untouched                        |
| The user closed a screen      | `cancelled`                                                                   | Nothing shown, nothing recorded                         |
| This build cannot link Google | `setup`                                                                       | Shown, never retried by itself                          |
| Unexpected                    | `generic`                                                                     | Shown, and reported without record contents             |

## Complexity Tracking

| Violation                                           | Why it exists                                                                              | Simpler alternative                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------ |
| Principle I: built without a spec                   | It started as a trial branch (`spike/drive-backup`, PR #39) and grew through pull requests | None now; spec 013 records it        |
| Principle VIII: `start.tsx` uses the store directly | No reason found                                                                            | Not part of this feature's follow-up |

## Follow-up (done in #218)

Findings 1, 2, 5 and 6 were fixed on 2027-01-02, as tasks T035 to T038, in TypeScript only:

- **1**: the size limit is gone. `withTimeout` can be restarted, so a download is limited by silence and not by its length.
- **2**: the sheet has one more sentence when nothing is linked, and `deleteAccount` takes what the sheet said and stops when it is no longer true.
- **5**: Home's permission warning opens the Account screen, as the "sign in again" one did.
- **6**: `retryOnReturn` starts the waits over, and Home schedules the next retry after every read of the backup state. It schedules none while a conflict waits or no account is linked.

The note written before them:

The owner wants findings 1, 2, 5 and 6 of the [spec](spec.md#findings) fixed in a separate branch and pull request. They are listed in [tasks.md](tasks.md). How to fix them is not decided here. The other findings have no fix planned.

## Update 2027-01-02: the Account screen's header

**Input**: [User Story 8](spec.md), FR-044 to FR-049. Branch `feature/account-hero-row`, PR #208.

### Summary

The sync card goes. The header becomes a row of photo, name and email, with the sync row under it. The states, their texts and their actions stay as they were.

### Technical Context

No new dependency, data, permission or text. It is TypeScript only, so it needs no new APK. Nothing is unknown, so there is no `research.md`, `data-model.md` or `contracts/` for this update.

### Constitution Check

| Principle        | Status           | Notes                                                                                 |
| ---------------- | ---------------- | ------------------------------------------------------------------------------------- |
| I. Spec-Driven   | Not met in order | The owner approved drawings and the code was written first; this update records it.   |
| II. Simplicity   | Met              | The card becomes a row. No new shared component.                                      |
| V. Design System | Met              | The link is a variant of the shared `Button`, so progress and the disabled look stay. |
| VI. Arabic/RTL   | Met              | Start and end follow the app's language.                                              |
| VII. Tests       | Met              | `tests/integration/backup/backup-screen.test.tsx`.                                    |
| X. Agent Safety  | Met              | Its own branch and pull request; merged only on the owner's word.                     |

The other principles are not touched: no record, no permission and no layer changes.

### Decisions

- **The link is a `Button` variant**, not a tappable `Text`: it keeps the touch area, the loader and the lock against a second press. A separate link component was rejected as a near copy.
- **The row keeps the link's height when there is no link** (FR-046), so nothing under the header moves.
- **The wordmark leaves this screen only.** The start screen keeps it.

### Source Code

```text
src/app/(app)/backup.tsx                   # hands the sync row to the header
src/features/backup/AccountHeroCard.tsx    # photo beside name and email, then the sync row
src/features/backup/SyncRow.tsx            # replaces SyncCard.tsx
src/components/Button.tsx                  # the `link` variant
```

`specs/DESIGN.md` §36 describes the same screen.

### How to check

On a phone, with a test Google account: open the Account screen with everything saved; add a record and come back; tap "Sync"; repeat with no connection; switch to English and the light theme; sign out.
