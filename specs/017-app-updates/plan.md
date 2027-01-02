# Implementation Plan: App updates

**Branch**: `feature/017-app-updates` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/017-app-updates/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `2dbe290`, not work to be done. Findings 2 to 6 were fixed afterwards in #211, and the lines they changed are updated. The rest of the follow-up at the end belongs to other branches. The choices behind the code are in [research.md](research.md).

## Summary

Two small state stores, one for quick updates (OTA) and one for new versions (APK), hold what the app knows. A component with no screen of its own runs the checks from the app's layout and applies what is ready when the user leaves. The Home sheet and the Settings row only show those stores. Installing an APK, and telling Wi-Fi from mobile data, need a local native module. Two GitHub workflows publish.

| Topic                | How it works today                                                                                                              | Where                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Quick updates        | `expo-updates` checks and downloads. Its own automatic check is off, so the app decides when                                    | `appUpdate.ts`, `app.config.ts`                                              |
| Which APKs fit       | The runtime is a fingerprint of the native side, without the version number                                                     | `app.config.ts`, `fingerprint.config.js`                                     |
| Size before download | The app asks each new file for its size, because Expo's server doesn't give a total                                             | `appUpdate.ts` (`updateDownloadSize`)                                        |
| New versions         | GitHub's list of releases, asked with an ETag so an unchanged list doesn't count against GitHub's limit                         | `apkUpdate.ts` (`check`, `pickRelease`)                                      |
| APK download         | Android's DownloadManager from 1.2.0; otherwise inside the app                                                                  | `apkUpdate.ts` (`fetchApk`), `modules/app-updater/`                          |
| Integrity            | SHA-256 worked out natively, compared with the release's `.sha256` file before every install                                    | `apkUpdate.ts` (`verifyApkFile`, `install`)                                  |
| Install              | A PackageInstaller session. No screen on Android 12+ once the user has allowed Nuqta                                            | `modules/app-updater/`                                                       |
| When to apply        | The app is in the background, on a tab, with no screen of its own open and no export being saved, and the backup queue is empty | `UpdateRunner.tsx`, `systemScreen.ts`, `unfinishedWork.ts`, `backupQueue.ts` |
| Background notice    | A daily task that asks GitHub and posts one local notification per version                                                      | `updateCheckTask.ts`                                                         |
| What's new           | A list of texts per version, compared with the last version seen                                                                | `whatsNew.ts`, `changelog.ts`                                                |
| Publishing           | One workflow for quick updates, one for new versions                                                                            | `ota-update.yml`, `release.yml`                                              |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58; Kotlin for the updater module; Node scripts in the workflows

**Primary Dependencies**: `expo-updates` ~58.0.25, `expo-file-system` ~58.0.18 (legacy API), `expo-notifications` ~58.1.12, `expo-background-task` ~58.0.16, Zustand 4, TanStack Query 5 ("What's new" only)

**Storage**: No table in the notebook. See [data-model.md](data-model.md).

**Testing**: Jest, with Expo, GitHub and the native module simulated. The Kotlin module, the background check and its notification have no automated tests. The numbering script is tested; the rest of the workflows is not.

**Target Platform**: Android 7 and later; Arabic (RTL) and English; light and dark

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`, with local native modules in `modules/`), plus GitHub workflows

**Performance Goals**: No target was recorded. The limits are 30 seconds for a check, 10 seconds for the size, 15 seconds for the hash file, and 10 minutes for a download inside the app.

**Constraints**:

- A quick update carries JavaScript, texts and images only. Any change to `modules/app-updater`, `app.config.ts` settings or a native package needs a new APK.
- Older APKs may run newer code, so every native function added later is checked before use.
- Quick updates aren't signed. Adding a signing certificate to the APK would make it refuse them.
- GitHub allows 60 requests an hour from one address without an account.

**Scale/Scope**: 10 feature files, 1 native module, 1 background task, 2 workflows and 1 script

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same. What is not met is explained in Complexity Tracking._

| Principle               | Status                | Notes                                                                                                                                                          |
| ----------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 017 records it afterwards.                                                                             |
| II. Simplicity          | Met                   | One sheet and one row show the same two stores. The installer is a small module of the app's own in place of two packages (#64).                               |
| III. Domain Correctness | Not applicable        | Updates don't touch money or records.                                                                                                                          |
| IV. Security            | Met, with a gap       | Nothing from the notebook is sent, no credential is in the app, and APKs are checked. Publishing can still avoid the approval from older branches (Finding 1). |
| V. Design System        | Met                   | Shared `BottomSheet`, theme tokens and `NuqtaLoader`.                                                                                                          |
| VI. Arabic/RTL          | Met                   | Texts are in `home`, `settings` and `changelog`, in both languages.                                                                                            |
| VII. Tests              | Met, with a gap       | The required kinds of test don't apply to most of this. The background check has none, and Findings 2 to 5 had no test that would have caught them until #211. |
| VIII. Boundaries        | Met, with a deviation | The feature folder talks to Expo, GitHub and the native module itself, with no service between. The background task in `services/` takes functions from it.    |
| IX. Scope               | Met                   | The notification is made on the phone (ADR-032). There is no push and no server of our own.                                                                    |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                                                            |

## Project Structure

### Documentation (this feature)

```text
specs/017-app-updates/
├── spec.md
├── plan.md                          # this file
├── research.md                      # the technical choices and their sources
├── data-model.md                    # the states, and what is kept
├── contracts/published-update.md    # what a release and a quick update must look like
├── quickstart.md                    # how to check it
├── checklists/requirements.md       # the spec's own quality check
├── checklists/updates.md            # for the reviewer
└── tasks.md
```

### Source Code (repository root)

```text
src/features/updates/
├── appUpdate.ts            # quick updates: check, size, download, restart
├── apkUpdate.ts            # new versions: check, download, hash, install
├── UpdateRunner.tsx        # runs both checks, applies on leaving
├── UpdateSheet.tsx         # "Update available" on Home
├── UpdateRow.tsx           # the row in Settings
├── checkNow.ts             # "Check for update"
├── otaNumber.ts            # the update's number, written by the workflow
├── runningUpdate.ts        # which update is running, for About
├── whatsNew.ts, WhatsNewSheet.tsx

src/content/changelog.ts                        # what each version brought
src/services/notifications/updateCheckTask.ts   # the daily check
src/features/notifications/NotificationsRunner.tsx   # a tap on the notification
src/lib/systemScreen.ts, unfinishedWork.ts, devApp.ts, timeout.ts
src/services/sheetExport/sheetExportService.ts  # marks an export as unfinished work
src/app/(app)/_layout.tsx, about.tsx, (tabs)/index.tsx, (tabs)/settings.tsx
modules/app-updater/                            # native: install, hash, network, downloads

app.config.ts, fingerprint.config.js, eas.json
.github/workflows/ota-update.yml, release.yml, android-apk.yml
scripts/ota-number.js
release-notes/

tests/unit/updates/                 # time limits, check now, numbers, What's new, Nuqta Dev
tests/integration/home/             # apk-browser-update, apk-update, update-sheet
tests/integration/settings/         # about-update, update-row
tests/integration/start/            # whats-new
```

**Structure Decision**: One feature folder. The layout runs it, and the screens only read its stores.

## How the main flows run

**Quick update**: check → size, unless on Wi-Fi → download, or wait for a tap → ready → the user leaves from a tab → the backup ends → still away? → restart. Leaving while an export is being saved doesn't count; the next leave does.

**Return to the APK's own code**: the check carries its own mark (`isRollBackToEmbedded`) → recorded, with nothing to download → ready → applied like a quick update. When the APK's own code is already running, it ends there.

**New version**: the quick-update side is idle → ask GitHub → offer → tap → download → hash → install, at once if the sheet is still open, or the next time the user leaves from a tab. When Android has to ask, it is at once or from the sheet.

**"Check for update"**: the quick update first, then GitHub, without the usual waits. "You're on the latest version" needs an answer from both, or from Expo alone when Google Play installed the app.

**Publishing a quick update**: the owner's approval → branch rule → type check, lint, tests → does a finished APK fit? → number → publish → source maps to Sentry.

**Publishing a version**: the version changes on `master` → release notes exist? → tag → build → hash → draft → the owner publishes.

### Errors

| What failed                                  | What the user sees                          | Reported to Sentry |
| -------------------------------------------- | ------------------------------------------- | ------------------ |
| An automatic check                           | Nothing                                     | No                 |
| "Check for update"                           | "Couldn't check. Check your internet."      | No                 |
| Any download                                 | That it didn't download, with "Try again"   | No                 |
| The hash differs                             | That it didn't download, with "Try again"   | Yes                |
| The hash is missing or malformed             | That it wasn't installed, with "Try again"  | Yes                |
| The hash can't be read (no connection)       | That it wasn't installed, with "Try again"  | No                 |
| The install was refused, failed or got stuck | That it wasn't installed, with "Try again"  | No                 |
| The restart on a quick update                | Nothing. The update opens at the next start | No                 |

## Complexity Tracking

| Deviation                                    | Why it exists                                                                     | Simpler alternative                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Principle I: built without a spec            | No reason found. It was built through pull requests                               | None now; spec 017 records it                                     |
| Principle IV: approval can be avoided        | The workflow's rules live in each branch's copy, and the token is repository-wide | Undecided (spec, Open question 2)                                 |
| Principle VIII: no service layer for updates | No reason found                                                                   | None planned. Updates aren't records, so no repository is missing |
| Two update systems instead of one            | A quick update can't carry native code (code comment, `apkUpdate.ts:14`)          | APKs only, which is how it was before #53                         |
| A native module to install APKs              | Android's installer needs native code (#64)                                       | The browser, as 1.0.0 does (#67)                                  |

## Follow-up (not part of this branch)

These are the owner's decisions of 2027-01-02. The fixes are in [tasks.md](tasks.md), and how to do each one is decided in its own branch.

- **Done in #211**: Findings 2 to 6, with no native code, so they can go out as a quick update to 1.2.0.
- **Needs a decision**: the rest of Finding 1 (spec, Open question 2).
- **Before the next release**: the phone tester updates from 1.2.0 to the new version.
- **Before Google Play**: the install permission and the APK updater leave the Play build, and the owner decides whether it gets quick updates.
- **No fix planned**: Findings 7 to 10.
