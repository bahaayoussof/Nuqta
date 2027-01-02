# Implementation Plan: Notifications

**Branch**: `feature/020-notifications` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/020-notifications/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It was written from `master` at `f9e98ab`. The follow-up at the end was done afterwards (#222), and everything here describes the code after it. The choices behind the code are in [research.md](research.md).

## Summary

The app books the next backup reminder with Android, and books it again each time the user leaves or returns, or a backup ends. A daily background task books the one after it while the app is closed, and looks for a new version and announces it. One component in the app's layout runs all of it while the app is open.

| Topic              | How it works today                                                                             | Where                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Booking reminders  | One dated notification, the next, under the id of the one on screen; the daily check books the one after it | `src/services/notifications/notifications.ts`, `syncBackupReminders` and `continueReminders` |
| Their times        | 20:00 on day 7, 14, 21… from the first change seen; with no account, 7, 14, 21, 51, 81…; a pure function | `src/services/notifications/backupReminder.ts`                             |
| Removing them      | What is booked and on screen, one change at a time; "Delete account" uses it too               | `src/services/notifications/bookings.ts`                                             |
| New version        | A background task, at most about once a day, that reads GitHub's list of releases              | `src/services/notifications/updateCheckTask.ts`, loaded first by `index.ts`          |
| Choices            | One entry in the phone's small storage, written one change at a time                           | `src/services/notifications/notificationPrefs.ts`                                    |
| When it all runs   | After Home shows, when the user leaves (after the automatic backup) or returns, and when the backup state changes | `src/features/notifications/NotificationsRunner.tsx`, `src/features/startup/afterHome.ts` |
| The switch         | Saves the choice, asks Android or opens its settings, then books or cancels                    | `src/features/notifications/useNotifications.ts`, `src/app/(app)/(tabs)/settings.tsx` |
| The sheet          | Shown once, after a new transaction                                                            | `NotificationsAskSheet.tsx`, called from `src/features/transactions/useTransactions.ts` |
| Taps               | The notification holds `home` or `backup`, and the runner goes to that screen, or back to it   | `NotificationsRunner.tsx`, `openScreens.ts`, `targetOf`                              |
| Texts              | Both languages, with the Arabic form for the number of days                                    | `src/i18n/locales/{ar,en}/settings.json`, `src/lib/countForm.ts`                     |
| Phone restart      | The library puts booked notifications back after a restart or an app update                    | `expo-notifications`                                                                 |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: `expo-notifications` 58.1.12, `expo-background-task` 58.0.16, which brings `expo-task-manager` 58.0.17

**Storage**: No table in the notebook. See [data-model.md](data-model.md).

**Testing**: Jest, with the notification library simulated (`tests/mocks/notifications.ts`). The reminders, the daily check and the texts are in `tests/unit/notifications/`, and the taps run on the real navigator.

**Target Platform**: Android 7 and later. Android asks for the permission from Android 13.

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`)

**Performance Goals**: No number recorded. Nothing here may slow the first screen (#178).

**Constraints**:

- No push service and no server (constitution, Principle IX).
- Nothing from the notebook in a notification (Principle IV).
- Android decides when the daily check runs, only with a connection, and can deliver a reminder late. It runs no code of the app when one comes.
- The library, its icon and its colour are native: changing them needs a new APK. Texts, times and the rules for booking can go out in a quick update, to phones that have 1.2.0.

**Scale/Scope**: 5 service files, 4 feature files, 2 kinds of notification, 4 texts in each language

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
| VII. Tests              | Met                   | The required kinds of test don't apply. The rules for booking have their own.                                              |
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
├── bookings.ts                              # what Android holds, and taking it away
├── notificationPrefs.ts                     # the choices
└── updateCheckTask.ts                       # the daily check
src/features/notifications/
├── NotificationsRunner.tsx                  # when it runs, and taps
├── NotificationsAskSheet.tsx                # the sheet
├── openScreens.ts                           # whether a tap may go back to Home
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
tests/integration/settings/notifications-runner.test.tsx
tests/unit/notifications/
tests/integration/home/update-sheet.test.tsx
tests/unit/startup/afterHome.test.tsx
tests/mocks/notifications.ts
```

**Structure Decision**: Services that work with no screen, because Android can start the app's code only to run the daily check, and a feature folder for what needs a screen.

## How the main flows run

**Turning on**: the switch or the sheet → the choice is saved → Android's prompt, or its settings when it can't ask → the daily check starts and the reminders are booked, if Android allows them. A refusal saves the choice as off.

**Leaving the app, returning, or a backup that ends**: are there changes that Drive doesn't have? → can't tell: change nothing. No: cancel the booked one, remove the one on screen and forget the first date. Yes: keep the first date (or take today, if the account was signed out since the last look), remember the time of this look, and book the next one again with the text for the current state.

**"Delete account"**: wait for a booking under way → cancel everything booked, remove everything on screen, forget the last tap → stop the daily check → delete the choices with the rest.

**A reminder**: Android shows it at its time, with no app code, in the place of the one on screen. Its text was fixed when it was booked.

**The daily check**: Android starts the task → is a reminder still to come? Yes: leave it. No: book the next of the 8 that follow the last look, from the saved dates, with the notebook closed → is the switch on and the permission given? → read GitHub's list → newer, and not announced? → load the language, show it, and remember the version.

**A tap**: Android opens the app → the notebook opens → the runner reads the tap and forgets it → a reminder goes to the backup screen, and a new version goes back to Home, unless a screen that can hold typed text is open.

### Errors

| What failed                                  | What happens                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------- |
| Reading whether there are unsaved changes    | Nothing changes: the reminders and the first date stay                           |
| Reading Android's permission                 | Counts as blocked                                                               |
| Booking the reminder                         | None is booked until the next daily check or look                                |
| Reading what is booked, in the daily check   | Nothing changes, and the next run tries again                                   |
| The saved choices can't be read              | Counts as off and never asked                                                   |
| The daily check: no connection, or an error  | Nothing shows, and the next run tries again                                     |
| The phone has no background tasks            | No daily check. Home still offers new versions, and only the first reminder comes while the app stays closed |

None of these is reported to Sentry.

## Complexity Tracking

| Deviation                          | Why it exists                                                             | Simpler alternative                          |
| ---------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------- |
| Principle I: built without a spec  | No reason found. It was built through pull requests                       | None now; spec 020 records it                |
| The daily check books reminders too | They must still come when the app isn't opened, and never two on screen (research.md, 13) | 8 booked ahead, which puts two on screen |
| A background task                  | A new version was seen only on Home (#131, ADR-032)                       | Home's offer alone, as it was before         |

## Follow-up (done in #222)

These are the owner's decisions of 2027-01-02, done the same day as tasks T019 to T027 in [tasks.md](tasks.md).

- **One pull request**: all 7 findings, and the two decided changes (DC-001, DC-002), in TypeScript only.
- **For the tester, with the fixes**: a reminder after a phone restart, and both notifications on a released version (spec, Open question 1).

How, where the decisions left it open:

- **A month is 30 days**, so the days stay one rule with no short months, and the debug setting shortens both kinds of step alike. The 8 that come with the app closed cover about two months, and about six with no account linked.
- **The days are calendar days**: a change noticed at 23:00 on a Friday is reminded about at 20:00 the next Friday. Waiting for 7 full days would make it Saturday.
- **After a sign-out the first 3 count from that day** (owner, 2027-01-02). The choices keep whether an account was linked at the last look, so a sign-out is noticed wherever it happens.
- **The ids of 1.2.0 are still known**, so the first booking after the update cancels the eight it booked, and takes the place of the one it left on screen.
- **One reminder is booked at a time** (owner, 2027-01-02: never two on screen). The cost: with the app closed, a phone that can't run the daily check for a week misses the next reminder. Before, it came beside the old one.
