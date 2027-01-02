---
description: 'Task list for 018 Crash reporting (retroactive)'
---

# Tasks: Crash reporting

**Input**: Design documents from `specs/018-crash-reporting/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/sentry-report.md](contracts/sentry-report.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T021 describe work that is already on `master` at `9a93a26`. They are grouped by user story, not in the order the work was done. `[x]` means the code exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. T022 to T025, the first of the fixes the owner chose, were done afterwards in #217. The only open tasks are T026 to T028, which belong to other branches.

**Tests**: The test files named here exist, unless a task says that it adds one.

## Format: `[ID] [P?] [Story] Description with file path (pull requests)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 faults reach the owner, US2 the notebook stays out, US3 phones per version, US4 the policy, US5 real file and line.

---

## Phase 1: Setup

- [x] T001 `@sentry/react-native`, held at 8.39.0, in `package.json` (#66)
- [x] T002 The release build works with it, and its screen recorder is left out of the APK, in `plugins/withAndroidBuildSettings.js` (#66, #77)
- [x] T003 Only the attribute names that Sentry reads are in the app's code, in `metro.config.js` and `plugins/metro-stubs/sentry-attributes.js`, with a test in `tests/unit/diagnostics/metroStubs.test.ts` (#105)

---

## Phase 2: Foundational

**Purpose**: The parts every report uses.

- [x] T004 Start Sentry for errors only, before the first screen, in `src/services/diagnostics/sentry.ts` and `src/app/_layout.tsx` (#66)
- [x] T005 `reportError`, which names the area and never throws, in `src/services/diagnostics/sentry.ts` (#66)
- [x] T006 The app code sends nothing in debug builds (#103) or in Nuqta Dev (#162), in `src/services/diagnostics/sentry.ts` and `src/lib/devApp.ts`, with a test in `tests/unit/updates/devApp.test.ts`. The Android side still sent, until T022

---

## Phase 3: User Story 1 - The owner learns about a fault nobody reported (Priority: P1)

**Goal**: Unexpected failures are reported with no work from the user.

**Independent Test**: The independent test of User Story 1 in [spec.md](spec.md), with the test build that [quickstart.md](quickstart.md) describes.

- [x] T007 [US1] The error screen reports an error while drawing, in `src/components/ErrorScreen.tsx`, with a test in `tests/unit/components/errorScreen.test.tsx` (#101)
- [x] T008 [US1] Unexpected backup failures, and records a merge skipped, in `src/services/backup/backupService.ts` and `src/features/backup/useBackup.ts`, with tests in `tests/unit/backup/backupService.test.ts` (#69, #103)
- [x] T009 [US1] Failures to open, read or save the notebook, in `src/features/startup/useStoreGate.ts`, `src/features/startup/RecoveryActions.tsx` and `src/services/{persons,occasions,transactions}/*Repository.ts` (#66 for opening, #103 for the copy, #105 for reading and saving)
- [x] T010 [US1] The start screen, Android's secure storage, "What's new" and a bad APK hash, in `src/app/start.tsx`, `src/services/backup/deviceState.ts`, `src/features/updates/whatsNew.ts` and `src/features/updates/apkUpdate.ts` (#103, #100, #106 and #69, in that order)

---

## Phase 4: User Story 2 - The notebook never leaves in a report (Priority: P1)

**Goal**: A report says what failed and nothing about a person.

**Independent Test**: The independent test of User Story 2 in [spec.md](spec.md), against [contracts/sentry-report.md](contracts/sentry-report.md).

- [x] T011 [US2] Clean each report from the app code as it is sent, in `src/services/diagnostics/sentry.ts` (#66)
- [x] T012 [US2] Clean each trail entry as it is recorded, in `src/services/diagnostics/sentry.ts` (#91)
- [x] T013 [US2] Hide phone numbers however they are written, in `src/services/diagnostics/sentry.ts` (#103)
- [x] T014 [US2] Record nothing about taps, in `src/services/diagnostics/sentry.ts` (#204)
- [x] T015 [US2] Tests in `tests/unit/diagnostics/sentry.test.ts`

---

## Phase 5: User Story 3 - Know how many phones run each version (Priority: P2)

**Goal**: One phone counts once.

**Independent Test**: Step 4 of [quickstart.md](quickstart.md).

- [x] T016 [US3] Write the phone's id before Sentry starts, in `modules/device-id/` (#151)
- [x] T017 [US3] A test that fails when Sentry's Android library changes, in `tests/unit/diagnostics/deviceId.test.ts` (#151). The Kotlin itself is not run by any test

---

## Phase 6: User Story 4 - The user can read what is sent (Priority: P2)

**Goal**: The policy matches the app.

**Independent Test**: Steps 1 and 2 of [quickstart.md](quickstart.md).

- [x] T018 [US4] The policy in the app describes crash reports (#102) and the phone's code (#151), in both languages, in `src/features/settings/privacyPolicy.ts`, with a test in `tests/unit/settings/privacyPolicy.test.ts`. T023 completed it. The published page is out of date (Finding 1)

---

## Phase 7: User Story 5 - Reports point to real code (Priority: P2)

**Goal**: A file and a line in every report from the app code.

**Independent Test**: Steps 3 and 5 of [quickstart.md](quickstart.md).

- [x] T019 [US5] Upload an APK's source maps during its build, in `app.config.ts` and `metro.config.js` (#66)
- [x] T020 [US5] Upload a quick update's source maps after it is published, in `.github/workflows/ota-update.yml` (#66, #69)
- [x] T021 [US5] No upload from a Nuqta Dev release build, in `plugins/withDevAppId.js` (#162)

---

## Phase 8: Follow-up, on other branches

Not to be done on `feature/018-crash-reporting`. The details are in the spec's [Findings](spec.md#findings), and how to do each one is decided in its own branch. Each fix in the app comes with a test that fails without it.

### Pull request A (#217): what is sent, and what the policy says

- [x] T022 Finding 3 (FR-008): Sentry doesn't start at all in debug builds and Nuqta Dev, in `src/services/diagnostics/sentry.ts` and `src/app/_layout.tsx`, with tests in `tests/unit/diagnostics/sentry.test.ts`, `tests/unit/updates/devApp.test.ts` and `tests/unit/diagnostics/sentryStart.test.ts`, which runs Sentry's real library
- [x] T023 Finding 4 (FR-010, FR-011, FR-015, FR-023): reports from the app code hold only the facts on a list, the Android side records less in its trail, and the policy names what is left, in `src/services/diagnostics/sentry.ts` and `src/features/settings/privacyPolicy.ts`, with tests in `tests/unit/diagnostics/sentry.test.ts`, `tests/unit/diagnostics/sentryStart.test.ts` and `tests/unit/settings/privacyPolicy.test.ts`
- [x] T024 [P] Finding 8 (FR-006): "Delete account" removes the reports waiting on the phone, in `src/services/diagnostics/waitingReports.ts` and `src/services/backup/eraseDevice.ts`, with a test in `tests/unit/diagnostics/waitingReports.test.ts`
- [x] T025 Finding 9: correct the old comments, in `src/services/diagnostics/sentry.ts`, `scripts/stats-report.js` and `.github/workflows/release.yml`

### With the import and export fixes

- [ ] T026 Finding 7 (FR-002): an unexpected failure while saving an import or writing an export is reported, without the file's contents, in `src/services/sheetImport/sheetImportRepository.ts` (#212) and `src/services/sheetExport/sheetExportService.ts` (#213), with a test for each. Tick it once both are on `master`, and add the two areas to FR-002 and to [data-model.md](data-model.md). A file that can't be read isn't reported: spec 015 leaves it out (FR-028), and the user gets a message

### With the next APK

- [ ] T027 Finding 6: upload the file that gives Android crash reports their real names, in `app.config.ts` or `plugins/withAndroidBuildSettings.js`. It can be checked only on a real build
- [ ] T028 Finding 5: crash reports from the Android side hold the same short list of facts as FR-010. The root check has a setting in the manifest (`io.sentry.enable-root-check`); the rest needs Kotlin code that runs on each report before it is sent, for example in `modules/device-id/`. Then the policy's sentence about these reports goes, in `src/features/settings/privacyPolicy.ts`

---

## Recorded for later, not tasks

- **The owner's steps in Sentry**: delete NUQTA-1, NUQTA-8 and NUQTA-9, and turn on the option not to store internet addresses.
- **Needs the owner's decision**: an update for 1.0.1 and 1.1.0 (Finding 2), which would be an exception to spec 017, and the published page (Finding 1).
- **With a later policy change**: how long Sentry keeps reports.
- **When the first report from 1.1.0 or 1.2.0 arrives**: check that it shows real file names (quickstart step 5).
- **Before publishing on Google Play**: decide again about an off switch, and fill in the Data Safety form.
- **Accepted as it is**: the error text of Android crash reports (Finding 5).

## What was tried on a phone

| Behaviour                                         | Status                | Source                                                          |
| ------------------------------------------------- | --------------------- | --------------------------------------------------------------- |
| Reports reach Sentry                              | Seen                  | Owner, 2027-01-02: 21 reports in 10 issues                      |
| Readable file names, 1.0.1                        | Seen in one report    | Owner, 2027-01-02                                               |
| Reports from 1.1.0 and 1.2.0                      | Not confirmed         | Owner, 2027-01-02: none yet                                     |
| Source maps of quick updates                      | Uploaded              | Workflow logs of 1.1.0.3, 1.2.0.1 and one update of 1.0.1       |
| The same id after a reinstall                     | Not recorded          | No source says it was tried                                     |
| No taps in a report from 1.2.0.1                  | Not recorded          | No report from it yet                                           |
| The findings                                      | Not tried on a phone  | Spec. Sentry's list of releases supports Finding 3              |

## Dependencies & Execution Order

- T001 to T021 are done. Every story rests on the Setup and Foundational phases.
- T022, T023 and T025 change `sentry.ts` and go in order. T024 doesn't depend on them but ships in the same pull request.
- T024 changes the same file as task T024 of spec 016 (the export's share copy). Whichever comes second starts from the other.
- T026 waits for the import and export fixes, #212 and #213.
- T027 and T028 wait for the next APK.

### Parallel example

In pull request A, T024 can be worked on beside T022 and T023, because it touches another file.

## Implementation Strategy

The feature is complete and released, so there is no first version to plan. In pull request A, T022 came first: until it was fixed, every test build added to the numbers the owner reads.
