# Research: App updates

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** These are the technical choices found in the code and the history, not new research. A rationale is given only where a commit, a pull request or a code comment states it. No item in the plan's Technical Context needed clarification.

## 1. Quick updates: Expo's update service

- **Decision**: `expo-updates` with EAS Update (#53).
- **Rationale**: Changes to screens, texts and images reach people without a new APK (#53).
- **Alternatives considered**: None recorded.

## 2. Which APKs an update fits: a fingerprint of the native side

- **Decision**: The runtime version is a fingerprint. The app's version, `package.json` scripts, `.gitignore`, `eas.json` and the colour palette are left out of it.
- **Rationale**: An update can't land on an APK that lacks native code it needs (`app.config.ts`). The parts left out don't change the APK, yet editing one used to make the next update reach nobody (#97).
- **Alternatives considered**: None recorded.

## 3. When to apply: on leaving the app

- **Decision**: Restart or install when the user leaves from a tab, or at once while they watch the sheet.
- **Rationale**: Nothing they typed is lost (#63, #64).
- **Alternatives considered**: Restarting as soon as the download ended, and holding the start screen for up to 5 seconds (#53, #60). Both were replaced: a restart came while the user was in the app (#63), and a long start screen looks like a fault (`appUpdate.ts:25`).

## 4. Mobile data: up to 10 MB

- **Decision**: Any size on Wi-Fi. Up to 10 MB on mobile data. A tap above that or when the size is unknown.
- **Rationale**: Updates carry fixes, and an unknown size must not download without limit on a paid connection (`appUpdate.ts:12`, `:163`).
- **Alternatives considered**: A tap for every update on mobile data (#64), replaced in #135.

## 5. Where new versions come from: GitHub releases

- **Decision**: The public list of releases, with no token.
- **Rationale**: None is written down. The APKs were already published there (#37).
- **Alternatives considered**: None recorded.

## 6. Installing: the app's own native module

- **Decision**: `modules/app-updater`, with a PackageInstaller session.
- **Rationale**: It replaces `expo-application` and `expo-intent-launcher` (#64), and installs with no screen on Android 12 and later once the user allows it.
- **Alternatives considered**: Opening the APK's link in the browser. Version 1.0.0 still does that (#67).

## 7. Downloading the APK: Android's DownloadManager

- **Decision**: From 1.2.0, Android downloads it. The download inside the app stays for older APKs, and for phones where Android's service is off.
- **Rationale**: Closing the app or losing the connection used to cut the download off (#140).
- **Alternatives considered**: The download inside the app alone, as before.

## 8. Integrity: a hash beside the APK

- **Decision**: The release workflow publishes a SHA-256 file, and the app refuses an APK that doesn't match it or has none.
- **Rationale**: A damaged or changed file is never installed. A release with no hash was not made by the workflow (`apkUpdate.ts:42`, `:570`).
- **Alternatives considered**: Installing when the hash is missing and reporting it (#69), replaced in #91.

## 9. Signing quick updates: off

- **Decision**: Quick updates aren't signed.
- **Rationale**: Signing needs a paid Expo plan, and an APK with the certificate refuses unsigned updates (`app.config.ts`, `ota-update.yml`).
- **Alternatives considered**: A signed workflow was written in #65, for when the plan allows it.

## 10. Approval before publishing: a GitHub environment

- **Decision**: The job runs in the `ota-release` environment (#105). The owner set its reviewer and branch limits on 2027-01-02.
- **Rationale**: Updates are unsigned, so the approval and two-step sign-in stand between a stolen session and every phone (`ota-update.yml:41`).
- **Alternatives considered**: The branch rule inside the workflow file (#97). It stays, but each branch carries its own copy (spec, Finding 1).

## 11. The update's number: worked out when publishing

- **Decision**: The workflow reads earlier numbers from the messages on expo.dev and writes the next one into the code on its own machine.
- **Rationale**: Nobody types it, and `app.json` isn't changed, so the release workflow doesn't start (#121).
- **Alternatives considered**: A number of its own, such as 0.0.1. It didn't say which version the update belonged to (#121).

## 12. Telling people while the app is closed: a local notification

- **Decision**: A daily background check and one notification per version (ADR-032).
- **Rationale**: A new version was seen only on Home (#131).
- **Alternatives considered**: Push notifications. The constitution keeps them out of scope (ADR-032).
