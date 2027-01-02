# Research: Notifications

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** These choices were made while building. Reasons come from commits, pull requests, code comments and ADR-032. "None recorded" means no source names another option or a reason.

## 1. Made on the phone

- **Decision**: `expo-notifications`, with no push service.
- **Rationale**: There is no server, and push is out of scope (ADR-032; constitution, Principle IX).
- **Alternatives considered**: None recorded.

## 2. Eight reminders booked ahead

- **Decision**: 8 dated notifications, 7 days apart, in 8 fixed places.
- **Rationale**: They cover a phone where the app isn't opened for about two months. Fixed ids make a new booking replace the old one (`backupReminder.ts:13`, `:40`).
- **Alternatives considered**: None recorded.

## 3. Counting from the first change

- **Decision**: The 7 days count from when the app first saw a change that Drive doesn't have.
- **Rationale**: A notebook that is backed up and unchanged never gets a reminder (`notifications.ts:138`).
- **Alternatives considered**: Counting from the last backup, which the comment rejects.

## 4. Booking when the user leaves, after the automatic backup

- **Decision**: Wait for the backup that leaving starts, then book.
- **Rationale**: The comments give the order, not the reason. Booking after it means a backup that worked cancels the reminders.
- **Alternatives considered**: None recorded. Booking also when a backup ends would close Finding 5.

## 5. A daily background task for new versions

- **Decision**: `expo-background-task`, with at least 24 hours between runs.
- **Rationale**: A new version was seen only on Home. Android decides the time, and Home still shows the version if the task doesn't run (`updateCheckTask.ts:19`).
- **Alternatives considered**: None recorded.

## 6. One announcement for each version

- **Decision**: Keep the last version announced. Home's offer counts.
- **Rationale**: "Each version is announced once" (`notificationPrefs.ts:8`).
- **Alternatives considered**: None recorded.

## 7. The app's own sheet before Android's prompt

- **Decision**: Ask once in a sheet, after the first new transaction, and show Android's prompt only after a yes.
- **Rationale**: Android's prompt isn't spent on someone who says no to the sheet (`NotificationsAskSheet.tsx:19`).
- **Alternatives considered**: None recorded.

## 8. One switch, two kinds in Android

- **Decision**: One switch in Nuqta, and two entries in Android's settings.
- **Rationale**: Android's settings can still turn off either kind alone (`notifications.ts:14`). Why there is only one switch isn't recorded.
- **Alternatives considered**: None recorded.

## 9. Android's settings when it can't ask

- **Decision**: Keep the choice as "on" and open Android's settings.
- **Rationale**: Allowing it there is then enough (`useNotifications.ts:55`). No source says it was meant to happen right after a refusal (Finding 3).
- **Alternatives considered**: None recorded.

## 10. Set up after Home shows

- **Decision**: The first booking waits for Home, or 5 seconds.
- **Rationale**: 1.2.0 opened slowly (#178).
- **Alternatives considered**: At start, which is how it was before #178.

## 11. No exact alarms

- **Decision**: The app doesn't ask Android for exact alarms.
- **Rationale**: None recorded. A weekly reminder can be a little late.
- **Alternatives considered**: None recorded.

## 12. Decided on 2027-01-02, not built yet

- **Decision**: Reminders at 20:00 local time (DC-001). With no account linked, weekly for the first 3 and then monthly (DC-002).
- **Rationale**: The owner's decision. No reason was recorded with it.
- **Alternatives considered**: Keeping both as they are today.
