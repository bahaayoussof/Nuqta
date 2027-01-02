# Research: Crash reporting

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** These choices were made while building. Reasons come from commits, pull requests, code comments and ADR-030. "None recorded" means no source names another option.

## 1. Sentry, for errors only

- **Decision**: `@sentry/react-native`, stored in the EU. No tracing, profiling, screen recording, log collection or user identity.
- **Rationale**: A crash on someone's phone is otherwise invisible (ADR-030). A recording would show names and amounts, and traces and logs could carry record contents (`sentry.ts:8`).
- **Alternatives considered**: None recorded.

## 2. Cleaning in two places

- **Decision**: Clean a report when it is sent, and each trail entry when it is recorded.
- **Rationale**: The trail is copied to the Android side, whose reports never pass the first cleaning (#91).
- **Alternatives considered**: Cleaning only when sending, which is how it was before #91.

## 3. A list of what may stay, not of what must go

- **Decision**: A report from the app code keeps only listed fields of five groups: the system, the phone, the app, the runtime and the language settings. Labels have a list too (#217). Before, the five groups stayed whole.
- **Rationale**: The owner wants only what helps to fix a fault, and a list of what stays also keeps out what an upgrade adds.
- **Alternatives considered**: Naming every fact in the policy and removing none, which was this pull request's first version. A list of what to remove, which an upgrade would outgrow.

## 4. Taps are dropped whole

- **Decision**: No entry for a tap, in the trail or in a report.
- **Rationale**: Its text is often a name, a note or an amount, and no pattern finds a name (#204).
- **Alternatives considered**: Redacting the text, which is how it was before #204.

## 5. One id per phone

- **Decision**: A native module writes the first 32 characters of a SHA-256 of the Android ID, with a Nuqta prefix, to Sentry's id file before Sentry starts.
- **Rationale**: Sentry's random id goes away with the app, so a reinstall counted as a new phone. Hashing keeps the Android ID itself on the phone (#151).
- **Alternatives considered**: Sentry's random id, which is how it was before.

## 6. A test that stops an upgrade

- **Decision**: A test fails when Sentry's Android library isn't 8.67.0.
- **Rationale**: The id, and deleting the waiting reports, depend on files that the library doesn't promise to keep (`deviceId.test.ts`).
- **Alternatives considered**: None recorded.

## 7. Held at 8.39.0

- **Decision**: The exact version, left out of Expo's version check.
- **Rationale**: From 8.40.0, the Android library names a class that exists only from Android 17, and the release build stopped on it (`a9fdfe8`).
- **Alternatives considered**: A build rule alone (`8a13d04`). It stays, so that a later upgrade builds, but the build doesn't depend on it.

## 8. Expected failures aren't reported

- **Decision**: No connection, Drive full, a refused permission and similar are left out. A failure counts as "no connection" only when the network really failed.
- **Rationale**: They aren't bugs and would bury the real ones (`sentry.ts:132`). The narrower rule keeps bugs from hiding as "no internet" (`e3f4d00`, `3ec751e`).
- **Alternatives considered**: None recorded.

## 9. Sentry isn't started in test builds

- **Decision**: `initSentry` returns before `Sentry.init` in debug builds and in Nuqta Dev (#217).
- **Rationale**: Their noise would hide real crashes (#162), and their phones would count as users. Only `Sentry.init` starts the Android side: the library's own manifest sets `io.sentry.auto-init` to false, and the Expo plugin's `useNativeInit` is off.
- **Alternatives considered**: `enabled: false`, which is how it was. The library doesn't read it before starting its Android side (Finding 3). `enableNative: false` as well, which still starts the app side for nothing.

## 10. The screen recorder is left out of the APK

- **Decision**: Removed from the app's runtime, but kept while compiling.
- **Rationale**: The app never turns it on, and it takes space. Removing it from compiling too broke the build (`7350fbb`, `4197071`).
- **Alternatives considered**: Removing it everywhere, which failed.

## 11. Source maps matched by an id

- **Decision**: The bundler writes the same id into the code and its map. The APK build and the quick-update workflow each upload to one Sentry project.
- **Rationale**: A quick update doesn't upload by itself, so the workflow does it after publishing (`sentry.ts:26`). Without the key it only warns.
- **Alternatives considered**: None recorded.

## 12. A short list of attribute names in the app's code

- **Decision**: The app carries only the names from Sentry's list that Sentry reads.
- **Rationale**: A smaller download. A test compares the short list with the installed library (`d49b625`).
- **Alternatives considered**: None recorded.

## 13. Waiting reports are deleted as files

- **Decision**: "Delete account" deletes the `.envelope` files and what is in `outbox/`, under the app's cache folder `sentry/` (#217).
- **Rationale**: The library offers no call for it. It is running at that moment, watches the outbox folder, and keeps the current visit's state beside the reports, so the folders stay.
- **Alternatives considered**: Deleting the whole `sentry/` folder.

## 14. What the app code can change in Android's own reports

- **Decision**: Turn off three parts of the Android trail from the app code: system events, network state and taps (#217). Leave the facts about the phone to the next APK (T028).
- **Rationale**: The library passes those three settings to its Android side. It passes none for the facts: they are added by Android code after the app's settings are read, and the app code can't run on a native report.
- **Alternatives considered**: Turning off Android crash reports, which would hide real crashes.

## Still unknown

- Whether reports from 1.1.0 and 1.2.0 arrive with readable file names (spec, Open question 2).
- How long Sentry keeps reports. The owner wants the period in the policy.
