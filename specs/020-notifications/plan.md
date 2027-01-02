# Implementation Plan: Notifications

**Branch**: `feature/020-notifications` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/020-notifications/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `f9e98ab`, not work to be done. The only open work is the follow-up at the end, which belongs to another branch. The choices behind the code are in [research.md](research.md).

## Summary

The app books the backup reminders with Android ahead of time, and books them again each time the user leaves or returns. A daily background task looks for a new version and announces it. One component in the app's layout runs all of it while the app is open.

| Topic              | How it works today                                                                             | Where                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Booking reminders  | 8 dated notifications with fixed ids, cancelled and booked again each time                     | `src/services/notifications/notifications.ts`, `syncBackupReminders`                 |
| Their times        | 7, 14, 21… days from the first change seen; a pure function                                    | `src/services/notifications/backupReminder.ts`                                       |
| New version        | A background task, at most about once a day, that reads GitHub's list of releases              | `src/services/notifications/updateCheckTask.ts`, loaded first by `index.ts`          |
| Choices            | One entry in the phone's small storage, written one change at a time                           | `src/services/notifications/notificationPrefs.ts`                                    |
| When it all runs   | After Home shows, when the user leaves (after the automatic backup) and when the user returns  | `src/features/notifications/NotificationsRunner.tsx`, `src/features/startup/afterHome.ts` |
| The switch         | Saves the choice, asks Android or opens its settings, then books or cancels                    | `src/features/notifications/useNotifications.ts`, `src/app/(app)/(tabs)/settings.tsx` |
| The sheet          | Shown once, after a new transaction                                                            | `NotificationsAskSheet.tsx`, called from `src/features/transactions/useTransactions.ts` |
| Taps               | The notification holds `home` or `backup`, and the runner opens that screen                    | `NotificationsRunner.tsx`, `targetOf`                                                |
| Texts              | Both languages, with the Arabic form for the number of days                                    | `src/i18n/locales/{ar,en}/settings.json`, `src/lib/countForm.ts`                     |
| Phone restart      | The library puts booked notifications back after a restart or an app update                    | `expo-notifications`                                                                 |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: `expo-notifications` 58.1.12, `expo-background-task` 58.0.16, which brings `expo-task-manager` 58.0.17

**Storage**: No table in the notebook. See [data-model.md](data-model.md).

**Testing**: Jest, with the notification library simulated (`tests/mocks/notifications.ts`). The sheet, the switch and "after Home" are tested. The reminders, the daily check and the taps are not (Finding 7).

**Target Platform**: Android 7 and later. Android asks for the permission from Android 13.

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`)

**Performance Goals**: No number recorded. Nothing here may slow the first screen (#178).

**Constraints**:

- No push service and no server (constitution, Principle IX).
- Nothing from the notebook in a notification (Principle IV).
- Android decides when the daily check runs, and can deliver a reminder late.
- The library, its icon and its colour are native: changing them needs a new APK. Texts, times and the rules for booking can go out in a quick update, to phones that have 1.2.0.

**Scale/Scope**: 4 service files, 3 feature files, 2 kinds of notification, 4 texts in each language

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same. What is not met is explained in Complexity Tracking._

| Principle               | Status                | Notes                                                                                                                      |
| ----------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 020 records it afterwards.                                         |
| II. Simplicity          | Met                   | One switch and one runner.                                                                                                 |
| III. Domain Correctness | Not applicable        | It reads whether there are unsaved changes. It doesn't touch money or records.                                             |
| IV. Security            | Met                   | No record contents in a notification, and the policy names the request to GitHub.                                          |
| V. Design System        | Met                   | The sheet and the switch use the shared components.                                                                        |
| VI. Arabic/RTL          | Met                   | Both languages, with the right Arabic count form.                                                                          |
| VII. Tests              | Met, with a gap       | The required kinds of test don't apply, but the rules for booking have none (Finding 7).                                   |
| VIII. Boundaries        | Met                   | Screens use the feature's hooks, and the services do the work. `updateCheckTask.ts` imports from two features, for the version rules and the saved language. |
| IX. Scope               | Met                   | Push notifications are out of scope, and these are made on the phone (ADR-032).                                            |
| X. Agent Safety         | Met for this document | Documentation only.                                                                                                        |

## Project Structure

### Documentation (this feature)

```text
specs/020-notifications/
├── spec.md
├── plan.md                              # this file
├── research.md                          # the technical choices and their sources
├── data-model.md                        # what is kept, and what Android holds
├── contracts/notification-content.md    # what a notification can say and hold
├── quickstart.md                        # how to check it
├── checklists/requirements.md           # the spec's own quality check
├── checklists/notifications.md          # for the reviewer
└── tasks.md
```

### Source Code (repository root)

```text
index.ts                                     # loads the background task first
src/services/notifications/
├── notifications.ts                         # channels, permission, reminders, new version
├── backupReminder.ts                        # the times
├── notificationPrefs.ts                     # the choices
└── updateCheckTask.ts                       # the daily check
src/features/notifications/
├── NotificationsRunner.tsx                  # when it runs, and taps
├── NotificationsAskSheet.tsx                # the sheet
└── useNotifications.ts                      # the switch

src/components/Toggle.tsx                    # the switch's look
src/app/(app)/_layout.tsx                    # holds the runner
src/app/(app)/(tabs)/settings.tsx            # the switch's row
src/features/startup/afterHome.ts
src/features/transactions/useTransactions.ts # asks after a new transaction
src/features/updates/UpdateSheet.tsx         # waits while the sheet shows
src/services/backup/eraseDevice.ts           # "Delete account"
src/lib/systemScreen.ts, src/lib/countForm.ts
src/i18n/locales/{ar,en}/settings.json
app.json                                     # icon and colour

tests/integration/settings/notifications-ask-sheet.test.tsx
tests/integration/settings/notifications-toggle.test.tsx
tests/integration/home/update-sheet.test.tsx
tests/unit/startup/afterHome.test.tsx
tests/mocks/notifications.ts
```

**Structure Decision**: Services that work with no screen, because Android can start the app's code only to run the daily check, and a feature folder for what needs a screen.

## How the main flows run

**Turning on**: the switch or the sheet → the choice is saved → Android's prompt, or its settings when it can't ask → the daily check starts and the reminders are booked, if Android allows them.

**Leaving the app**: the automatic backup ends → are there changes that Drive doesn't have? → no: cancel all 8 and forget the first date. Yes: keep the first date, cancel all 8 and book the next 8 with the text for the current state.

**A reminder**: Android shows it at its time, with no app code. Its text was fixed when it was booked.

**The daily check**: Android starts the task → is the switch on and the permission given? → read GitHub's list → newer, and not announced? → load the language, show it, and remember the version.

**A tap**: Android opens the app → the notebook opens → the runner reads the tap → the screen opens.

### Errors

| What failed                                  | What happens                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Reading whether there are unsaved changes    | Counts as "none": the reminders are cancelled and the count restarts (Finding 4) |
| Reading Android's permission                 | Counts as blocked                                                               |
| Booking one reminder                         | That one is skipped, and the others are booked                                  |
| The saved choices can't be read              | Counts as off and never asked                                                   |
| The daily check: no connection, or an error  | Nothing shows, and the next run tries again                                     |
| The phone has no background tasks            | No daily check. Home still offers new versions                                  |

None of these is reported to Sentry.

## Complexity Tracking

| Deviation                          | Why it exists                                                             | Simpler alternative                          |
| ---------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------- |
| Principle I: built without a spec  | No reason found. It was built through pull requests                       | None now; spec 020 records it                |
| 8 reminders booked, not one        | They must still come when the app isn't opened (`backupReminder.ts:13`)   | One, which would stop after the first week   |
| A background task                  | A new version was seen only on Home (#131, ADR-032)                       | Home's offer alone, as it was before         |

## Follow-up (not part of this branch)

These are the owner's decisions of 2027-01-02. The tasks are in [tasks.md](tasks.md), and how to do each one is decided in that branch.

- **One pull request**: all 7 findings, and the two decided changes (DC-001, DC-002). They look possible without native code.
- **For the tester, with the fixes**: a reminder after a phone restart, and both notifications on a released version (spec, Open question 1).

The two changes touch the same times. 8 reminders booked ahead cover about two months today. With monthly ones, the same 8 cover longer while no account is linked. What the first 3 count from after a sign-out isn't decided, and is settled in that branch.
