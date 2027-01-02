# Implementation Plan: Crash reporting

**Branch**: `feature/018-crash-reporting` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/018-crash-reporting/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `9a93a26`, not work to be done. Findings 3, 4, 8 and 9 were fixed afterwards in #217, and the lines they changed are updated. The open work is the follow-up at the end, which belongs to other branches. The choices behind the code are in [research.md](research.md).

## Summary

One file starts Sentry, cleans what the app code sends and offers `reportError` to the rest of the app. Sentry's Android library works beside it and sends its own reports and the "app opened" signal. A small native module gives that library the phone's id before it starts. Source maps are uploaded by the APK build and by the quick-update workflow.

| Topic               | How it works today                                                                                      | Where                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Start               | When the layout's file loads, before the first screen                                                   | `src/app/_layout.tsx`, `initSentry`                         |
| Unhandled errors    | Sentry's own handlers, in the app code and on the Android side                                          | `@sentry/react-native`                                      |
| Errors in a screen  | The error screen reports once and offers "Try again"                                                    | `src/components/ErrorScreen.tsx`                            |
| Handled failures    | `reportError(scope, error)`, which never throws                                                         | `src/services/diagnostics/sentry.ts`, and its callers below |
| Cleaning at sending | `scrubSentryEvent`, for reports from the app code only                                                  | `sentry.ts`                                                 |
| Cleaning at record  | `scrubBreadcrumb`: taps are dropped, other entries lose their data. Android's copy is clean too         | `sentry.ts`                                                 |
| Phone's id          | A hash of the Android ID, written to the file where Sentry's library looks for its own id               | `modules/device-id/`                                        |
| Test builds         | Sentry isn't started in a debug build or under a `.dev` app id, so neither side runs                    | `sentry.ts`, `src/lib/devApp.ts`                            |
| Delete account      | The reports waiting on the phone are deleted                                                            | `waitingReports.ts`, `src/services/backup/eraseDevice.ts`   |
| Facts about the phone | Reports from the app code keep a short list. The Android side adds its own to the ones it makes       | `sentry.ts`                                                 |
| No screen recording | The recorder is left out of the APK                                                                     | `plugins/withAndroidBuildSettings.js`                       |
| Source maps, APK    | Sentry's Expo plugin uploads them during the build                                                      | `app.config.ts`, `metro.config.js`                          |
| Source maps, update | The last step of the workflow uploads them                                                              | `.github/workflows/ota-update.yml`                          |
| Policy              | The section "Crash reports and updates", in Arabic and English                                          | `src/features/settings/privacyPolicy.ts`                    |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58; Kotlin for the id module

**Primary Dependencies**: `@sentry/react-native` 8.39.0, held at that version, which brings Sentry Android 8.67.0

**Storage**: No table in the notebook. Two places in the app's private files: the id, and reports waiting to be sent. See [data-model.md](data-model.md).

**Testing**: Jest, with Sentry simulated. The cleaning, the settings passed to Sentry and the callers are tested. One test runs Sentry's real library over a simulated Android side, to see whether it starts. The Android side, the Kotlin module and the uploads have no automated tests; one test only reads the Kotlin file and the library's version.

**Target Platform**: Android 7 and later

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`, with local native modules in `modules/`), plus one GitHub workflow

**Performance Goals**: None recorded

**Constraints**:

- No pattern recognises a name, so the cleaning can't replace the rule against record contents in an error.
- The cleaning doesn't run on Android reports.
- The id module, the Sentry package and the build plugins are native: changing them needs a new APK. The cleaning, the callers and the policy can go out in a quick update.
- An upgrade of the Sentry package can move the id's file or change what the library collects.

**Scale/Scope**: 2 service files, 1 native module, 10 areas that report, 1 workflow step

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same. What is not met is explained in Complexity Tracking._

| Principle               | Status                | Notes                                                                                                                                                   |
| ----------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 018 records it afterwards.                                                                      |
| II. Simplicity          | Met                   | One file wraps Sentry, and the app calls one function.                                                                                                  |
| III. Domain Correctness | Not applicable        | Reporting doesn't touch money or records.                                                                                                               |
| IV. Security            | Not fully met         | Errors only, cleaned, and stored in the EU. But older installs record taps, and the published page is wrong (Findings 1, 2). |
| V. Design System        | Met                   | The error screen uses the shared theme and button.                                                                                                      |
| VI. Arabic/RTL          | Met                   | The error screen and the policy are in both languages.                                                                                                  |
| VII. Tests              | Met, with a gap       | The required kinds of test don't apply. The test of the off switch checked only the setting, so it couldn't catch Finding 3; #217 added one that can.          |
| VIII. Boundaries        | Met                   | A service that features, screens and other services call.                                                                                               |
| IX. Scope               | Met                   | An outside service, but no server of our own (ADR-030).                                                                                                 |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                                                     |

## Project Structure

### Documentation (this feature)

```text
specs/018-crash-reporting/
├── spec.md
├── plan.md                          # this file
├── research.md                      # the technical choices and their sources
├── data-model.md                    # what is kept on the phone, and the areas that report
├── contracts/sentry-report.md       # what leaves the phone
├── quickstart.md                    # how to check it
├── checklists/requirements.md       # the spec's own quality check
├── checklists/reporting.md          # for the reviewer
└── tasks.md
```

### Source Code (repository root)

```text
src/services/diagnostics/sentry.ts       # start, cleaning, reportError
src/services/diagnostics/waitingReports.ts  # deletes the waiting reports
src/app/_layout.tsx                      # starts it and wraps the app
src/components/ErrorScreen.tsx           # errors while drawing a screen
src/lib/devApp.ts                        # is this Nuqta Dev?
src/features/settings/privacyPolicy.ts   # what the user is told
modules/device-id/                       # native: the phone's id

src/app/start.tsx                                       # callers of reportError
src/features/startup/useStoreGate.ts, RecoveryActions.tsx
src/features/backup/useBackup.ts
src/features/updates/apkUpdate.ts, whatsNew.ts
src/services/backup/backupService.ts, deviceState.ts
src/services/{persons,occasions,transactions}/*Repository.ts

app.config.ts, metro.config.js
plugins/withAndroidBuildSettings.js, plugins/withDevAppId.js
plugins/metro-stubs/sentry-attributes.js
.github/workflows/ota-update.yml

tests/unit/diagnostics/                  # sentry, sentryStart, waitingReports, deviceId, metroStubs
tests/unit/settings/privacyPolicy.test.ts
tests/unit/components/errorScreen.test.tsx
tests/unit/updates/devApp.test.ts
```

**Structure Decision**: One service file for reporting and a small one for the waiting reports, and one native module because the id must be ready before the app code runs.

## How the main flows run

**App opens**: Android starts the app → the id module writes the id's file → the app code loads → Sentry starts, with its Android side → the "app opened" signal is sent.

**An error in the app code**: the error → Sentry adds the phone's facts and the trail → `scrubSentryEvent` → sent, or kept until there is a connection.

**A crash on the Android side**: the crash → Sentry's library writes the report → sent at once if it can, otherwise at the next start. Nuqta's cleaning doesn't run.

**Something worth a trail entry**: a request, a network change → `scrubBreadcrumb` → kept in the app code and copied to the Android side. A tap stops at `scrubBreadcrumb`.

**Source maps**: the bundler writes the same id into the code and its map → the map is uploaded → Sentry matches a report to its map by that id.

### Errors

| What failed                           | What happens                                                          |
| ------------------------------------- | --------------------------------------------------------------------- |
| `reportError` itself                  | Ignored. The user sees only the message for the original failure      |
| The id can't be worked out or written | Sentry uses its own random id                                         |
| No connection                         | The report waits, with at most 30 waiting                             |
| The upload key is missing on GitHub   | The quick update still goes out, with a warning                       |
| A crash before the app code starts    | Not reported                                                          |

## Complexity Tracking

| Deviation                                     | Why it exists                                                                     | Simpler alternative                                                |
| --------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Principle I: built without a spec             | No reason found. It was built through pull requests                               | None now; spec 018 records it                                      |
| Principle IV: taps on older installs          | Sentry's default, noticed only in the audit of 2027-01-01                         | Undecided for 1.0.1 and 1.1.0 (spec, Open question 1)              |
| Principle IV: the published page              | It was left as an owner's step. The policy in the app was completed in #217        | The page is the owner's decision                                   |
| A native module for the id                    | Sentry reads the id from a file before any app code runs (#151)                   | Sentry's random id, which counts a reinstall as a new phone        |
| The Sentry package is held at an old version  | Later ones stopped the release build (`a9fdfe8`)                                  | Upgrade once the build compiles against API 37                     |

## Follow-up (not part of this branch)

These are the owner's decisions of 2027-01-02. The fixes are in [tasks.md](tasks.md), and how to do each one is decided in its own branch.

- **Done in #217**: Findings 3, 4, 8 and 9, without native code.
- **With the import and export fixes**: Finding 7, in #212 (saving an import) and #213 (the export).
- **With the next APK**: Finding 6, and fewer facts in Android crash reports (T028).
- **The owner's steps**: delete NUQTA-1, NUQTA-8 and NUQTA-9 in Sentry, turn on the option not to store internet addresses, and decide about the published page (Finding 1).
- **Needs a decision**: an update for 1.0.1 and 1.1.0 (Finding 2; spec, Open question 1).
- **With a later policy change**: the retention period.
- **Before Google Play**: decide again about an off switch, and fill in the Data Safety form.
- **Accepted as it is**: the error text of Android crash reports (Finding 5).
