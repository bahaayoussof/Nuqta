# Research: Notifications

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** Choices 1 to 11 were made before this document; 12 to 15 are from #222. These choices were made while building. Reasons come from commits, pull requests, code comments and ADR-032. "None recorded" means no source names another option or a reason.

## 1. Made on the phone

- **Decision**: `expo-notifications`, with no push service.
- **Rationale**: There is no server, and push is out of scope (ADR-032; constitution, Principle IX).
- **Alternatives considered**: None recorded.

## 2. Eight reminders booked ahead

- **Decision**: 8 dated notifications in 8 fixed places.
- **Rationale**: They cover a phone where the app isn't opened for about two months. Fixed ids make a new booking replace the old one (`backupReminder.ts`).
- **Alternatives considered**: None recorded.

## 3. Counting from the first change

- **Decision**: The 7 days count from when the app first saw a change that Drive doesn't have.
- **Rationale**: A notebook that is backed up and unchanged never gets a reminder (`notifications.ts`, `syncBackupReminders`).
- **Alternatives considered**: Counting from the last backup, which the comment rejects.

## 4. Booking when the user leaves, after the automatic backup

- **Decision**: Wait for the backup that leaving starts, then book.
- **Rationale**: The comments give the order, not the reason. Booking after it means a backup that worked cancels the reminders.
- **Alternatives considered**: None recorded. Since #222 they are also booked when the backup state changes, which covers a backup, a restore and a change of account that end with the app open.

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
- **Rationale**: Allowing it there is then enough (`useNotifications.ts:55`). It also happened right after a refusal, which no source says was meant; #222 ended that.
- **Alternatives considered**: None recorded.

## 10. Set up after Home shows

- **Decision**: The first booking waits for Home, or 5 seconds.
- **Rationale**: 1.2.0 opened slowly (#178).
- **Alternatives considered**: At start, which is how it was before #178.

## 11. No exact alarms

- **Decision**: The app doesn't ask Android for exact alarms.
- **Rationale**: None recorded. A weekly reminder can be a little late.
- **Alternatives considered**: None recorded.

## 12. 20:00, and fewer with no account

- **Decision**: Reminders at 20:00 local time (DC-001). With no account linked, weekly for the first 3 and then monthly (DC-002), counted from the day of a sign-out.
- **Rationale**: The owner's decision. Before it, a reminder could come at 1:00 at night, and someone who doesn't want Drive was asked every week.
- **Alternatives considered**: Keeping both as they were.

## 13. At most one reminder on screen

- **Decision**: The older ones are removed by the daily check, and when the app is opened.
- **Rationale**: Android replaces a notification on screen only with one that has the same id, and it holds one booking for each id. So 8 booked ahead need 8 ids.
- **Limit**: The library runs none of the app's code when a booked reminder comes with the app closed (`ExpoHandlingDelegate.kt`, 58.1.12), so TypeScript alone can't remove the older one at that moment. The owner accepts this until the next APK (spec, KI-001).
- **Alternatives considered**: Booking only the next reminder, and the one after it from the daily check. Tried in #222 and taken back: a phone that can't run the check for a week misses a reminder. One weekly repeating notification with one id. Its text is fixed, so the number of days would stay at 7, and it can't turn monthly. Android's groups: the older ones would still be there, folded under one line.

## 14. What a tap on "new version" does over a form

- **Decision**: Nothing but the check. The form stays, and Home offers the version when the user is back.
- **Rationale**: Going back to the Home that is open closes the screens above it, and a form would lose what was typed.
- **Alternatives considered**: A second Home above the form, which was Finding 6. Asking first, which puts a question in front of someone who only tapped a notification.

## 15. What "Delete account" calls

- **Decision**: `bookings.ts` holds what removes notifications, and needs nothing from the notebook.
- **Rationale**: `notifications.ts` reads the backup service, which loads `eraseDevice.ts`; using it there would be a circle.
- **Alternatives considered**: None.
