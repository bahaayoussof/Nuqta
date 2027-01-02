---
description: 'Task list for 017 App updates (retroactive)'
---

# Tasks: App updates

**Input**: Design documents from `specs/017-app-updates/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/published-update.md](contracts/published-update.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T028 describe work that is already on `master` at `2dbe290`, and the GitHub setting of 2027-01-02. They are grouped by user story, not in the order the work was done. `[x]` means the code or setting exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. T029 to T033, the fixes the owner chose, were done afterwards on their own branch (#211).

**Tests**: The test files named here exist.

## Format: `[ID] [P?] [Story] Description with file path (pull requests)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 quick updates, US2 new versions, US3 check from Settings, US4 What's new, US5 notification, US6 publishing.

---

## Phase 1: Setup

- [x] T001 `expo-updates`, with its own check off and the runtime as a fingerprint, in `package.json`, `app.config.ts` and `eas.json` (#53)
- [x] T002 What the fingerprint leaves out, in `fingerprint.config.js` (#53, #97)
- [x] T003 Native module for the installed version, the kind of network, the hash and the install, in `modules/app-updater/` (#64, #69, #92, #98)

---

## Phase 2: Foundational

**Purpose**: The parts both kinds of update use.

- [x] T004 Run the checks from the app's layout, the quick update first, in `src/features/updates/UpdateRunner.tsx` and `src/app/(app)/_layout.tsx` (#128, #129)
- [x] T005 Apply only after the backup, from a tab, and while the user is still away, in `src/features/updates/UpdateRunner.tsx`, `src/features/updates/appUpdate.ts` and `src/services/backup/backupQueue.ts` (#91, #101)
- [x] T006 Screens the app opened itself don't count as leaving, in `src/lib/systemScreen.ts` (#143, #144)
- [x] T007 One "Update available" sheet with its progress, in `src/features/updates/UpdateSheet.tsx` (#135 to #139, #141)
- [x] T008 No updates in Nuqta Dev, in `src/lib/devApp.ts` and `app.config.ts` (#162)

---

## Phase 3: User Story 1 - Fixes arrive by themselves (Priority: P1)

**Goal**: A quick update downloads and is applied with no work from the user.

**Independent Test**: Steps 2 to 5 of [quickstart.md](quickstart.md).

- [x] T009 [US1] Check at most hourly, download by network and size, restart on leaving, in `src/features/updates/appUpdate.ts` (#53, #60, #63, #64, #135)
- [x] T010 [US1] Time limits on the check and the download, in `src/features/updates/appUpdate.ts` (#148)
- [x] T011 [US1] The running update's number, id and date in About, in `src/features/updates/runningUpdate.ts` and `src/app/(app)/about.tsx` (#105, #119, #121)
- [x] T012 [US1] Tests in `tests/integration/home/update-sheet.test.tsx`, `tests/unit/updates/appUpdateTimeout.test.ts` and `tests/integration/settings/about-update.test.tsx`

---

## Phase 4: User Story 2 - Install a new version from inside the app (Priority: P1)

**Goal**: Find, download, check and install a new APK.

**Independent Test**: Steps 6 and 7 of [quickstart.md](quickstart.md), against [contracts/published-update.md](contracts/published-update.md).

- [x] T013 [US2] Find the newest release on GitHub, each time the user comes back, in `src/features/updates/apkUpdate.ts` (#67, #129)
- [x] T014 [US2] Download inside the app, or with Android's DownloadManager, in `src/features/updates/apkUpdate.ts` and `modules/app-updater/` (#64, #140, #159)
- [x] T015 [US2] Refuse an APK whose hash differs, is missing or can't be read, in `src/features/updates/apkUpdate.ts` (#69, #91)
- [x] T016 [US2] Install with no screen where Android allows it, otherwise ask, and recover a stuck install, in `src/features/updates/apkUpdate.ts` and `modules/app-updater/` (#64, #92, #98)
- [x] T017 [US2] Version 1.0.0 opens the APK's link in the browser, in `src/features/updates/apkUpdate.ts` (#67)
- [x] T018 [US2] Tests in `tests/integration/home/apk-update.test.tsx` and `tests/integration/home/apk-browser-update.test.tsx`. The Kotlin has no tests

---

## Phase 5: User Story 3 - Check for an update from Settings (Priority: P2)

**Goal**: An honest answer, and a way to get the update.

**Independent Test**: Step 8 of [quickstart.md](quickstart.md).

- [x] T019 [US3] Check both now, and show every state in one row, in `src/features/updates/checkNow.ts`, `src/features/updates/UpdateRow.tsx` and `src/app/(app)/(tabs)/settings.tsx` (#148)
- [x] T020 [US3] Tests in `tests/unit/updates/checkNow.test.ts` and `tests/integration/settings/update-row.test.tsx`

---

## Phase 6: User Story 4 - See what changed (Priority: P2)

**Goal**: A short list, once per version.

**Independent Test**: The end of step 6 of [quickstart.md](quickstart.md).

- [x] T021 [US4] The sheet, its texts per version and the version last seen, in `src/features/updates/whatsNew.ts`, `src/features/updates/WhatsNewSheet.tsx`, `src/content/changelog.ts` and `src/i18n/locales/{ar,en}/changelog.json` (#106)
- [x] T022 [US4] Tests in `tests/unit/updates/whatsNew.test.ts` and `tests/integration/start/whats-new.test.tsx`

---

## Phase 7: User Story 6 - Publish an update safely (Priority: P2)

**Goal**: Mistakes stop before they reach phones.

**Independent Test**: Step 1 of [quickstart.md](quickstart.md).

- [x] T023 [US6] Tag, build, hash and draft a release when the version changes, in `.github/workflows/release.yml` (#37, #48, #69)
- [x] T024 [US6] Publish a quick update after the checks, and only when an APK can take it, in `.github/workflows/ota-update.yml` (#53, #97)
- [x] T025 [US6] The next number for its version, in `scripts/ota-number.js` and `src/features/updates/otaNumber.ts`, with tests in `tests/unit/updates/otaNumber.test.ts` (#119, #121)
- [x] T026 [US6] The job runs in the `ota-release` environment, in `.github/workflows/ota-update.yml` (#105). The owner set its reviewer and branch limits in GitHub's settings on 2027-01-02. The rest of Finding 1 is open

---

## Phase 8: User Story 5 - Hear about a new version while the app is closed (Priority: P3)

**Goal**: One notification per version, for those who turned notifications on.

**Independent Test**: The independent test of User Story 5 in [spec.md](spec.md).

- [x] T027 [US5] Daily background check and its notification, in `src/services/notifications/updateCheckTask.ts` and `src/services/notifications/notifications.ts` (#131). It has no automated tests
- [x] T028 [US5] A tap opens Home and checks again, in `src/features/notifications/NotificationsRunner.tsx` (#131)

---

## Phase 9: Follow-up, on other branches

Not to be done on `feature/017-app-updates`. The details are in the spec's [Findings](spec.md#findings), and how to do each one is decided in its own branch. Each fix comes with a test that fails without it.

### Pull request A (#211): updates that get stuck or interrupt

- [x] T029 Finding 2 (FR-032): an instruction to return to the APK's own code is downloaded and applied, in `src/features/updates/appUpdate.ts`, with a test in `tests/integration/home/update-sheet.test.tsx`
- [x] T030 Finding 4 (SC-006): a failure doesn't stay once the update is withdrawn, and new versions are looked for again, in `src/features/updates/appUpdate.ts`, with a test in `tests/integration/home/update-sheet.test.tsx`
- [x] T031 Finding 5 (FR-001): a check with no answer doesn't count towards the hour, in `src/features/updates/appUpdate.ts`, with a test in `tests/integration/home/update-sheet.test.tsx`
- [x] T032 [P] Finding 3 (FR-014): an APK found at the start never opens Android's screens without a tap, in `src/features/updates/apkUpdate.ts`, with a test in `tests/integration/home/apk-update.test.tsx`
- [x] T033 [P] Finding 6 (FR-016, and FR-008 of spec 016): leaving during an export starts no restart or install, in `src/lib/unfinishedWork.ts`, `src/features/updates/UpdateRunner.tsx` and `src/services/sheetExport/sheetExportService.ts`, with tests in `tests/integration/home/update-sheet.test.tsx` and `tests/unit/sheetExport/exportSheet.test.ts`

---

## Recorded for later, not tasks

- **Needs the owner's decision**: how to close the rest of Finding 1 (spec, Open question 2).
- **Before the next release**: the phone tester updates from 1.2.0 to the new version (quickstart step 9).
- **Before publishing on Google Play**: the install permission and the APK updater leave the Play build, and the owner decides whether it gets quick updates.
- **From now on**: only the newest version gets quick updates, except for a serious data-loss bug. A bad one is undone by publishing a fixed or earlier version as a new one.
- **No fix planned**: Findings 7 to 10.

## What was tried on a phone

| Behaviour                                   | Status                | Source                                                                    |
| ------------------------------------------- | --------------------- | ------------------------------------------------------------------------- |
| Quick updates in general                    | Used by released apps | Nine numbered updates of 1.1.0; owner's reports in code comments (Dec 26) |
| From 1.2.0 to a newer version               | Not confirmed         | Owner, 2027-01-02                                                         |
| The Settings row                            | Not recorded          | #148 says "Not tried on a phone"                                          |
| The time limit on a download inside the app | Not recorded          | #159 says "Not tried on a phone"                                          |
| Approval before publishing                  | Set, no run since     | GitHub, 2027-01-02                                                        |
| The findings, and their fixes in #211       | Not tried             | Spec                                                                      |

## Dependencies & Execution Order

- T001 to T028 are done. Every story rests on the Setup and Foundational phases. US3 uses the code of US1 and US2. US5 uses the release check of US2.
- T029, T030 and T031 change the same file and go in order. T032 and T033 don't depend on them but ship in the same pull request.

### Parallel example

In pull request A, T032 can be worked on beside T029 to T031, because it touches another file.

## Implementation Strategy

The feature is complete and released, so there is no first version to plan. In pull request A, T029 came first: until then, one way to undo a bad quick update did nothing.
