---
description: 'Task list for 020 Notifications (retroactive)'
---

# Tasks: Notifications

**Input**: Design documents from `specs/020-notifications/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/notification-content.md](contracts/notification-content.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T018 describe work that is already on `master` at `f9e98ab`. They are grouped by user story, not in the order the work was done. `[x]` means the code exists. It does not mean the behaviour was tried on a phone: see "What was tried on a phone" below. T019 to T028 are the ones the owner chose on 2027-01-02. T019 to T027 and T029 were done in #222, and only T028, on a phone, is open.

**Tests**: The test files named here exist, unless a task says that it adds one.

## Format: `[ID] [P?] [Story] Description with file path (pull requests)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 backup reminder, US2 the choice, US3 new version, US4 the lock screen, US5 language.

---

## Phase 1: Setup

- [x] T001 `expo-notifications` and `expo-background-task` in `package.json`, with the icon and colour in `app.json` (#131). The libraries also put the reminders and the daily check back after a phone restart (FR-021)
- [x] T002 Simulated versions of both for the tests, in `tests/mocks/notifications.ts` (#131)

---

## Phase 2: Foundational

**Purpose**: The parts both notifications use.

- [x] T003 The choices kept on the phone, in `src/services/notifications/notificationPrefs.ts` (#131). They are apart from the Google account, so a sign-out leaves the switch as it was (FR-022), and `src/services/backup/eraseDevice.ts` clears them with the rest (FR-023)
- [x] T004 The two channels and Android's permission, in `src/services/notifications/notifications.ts` (#131)
- [x] T005 The runner: after Home shows, on leaving and on returning, in `src/features/notifications/NotificationsRunner.tsx` and `src/app/(app)/_layout.tsx` (#131), with the wait for Home in `src/features/startup/afterHome.ts` and a test in `tests/unit/startup/afterHome.test.tsx` (#178)

---

## Phase 3: User Story 1 - Be reminded that the notebook isn't backed up (Priority: P1)

**Goal**: A reminder every 7 days while Drive doesn't have everything.

**Independent Test**: Steps 4 and 5 of [quickstart.md](quickstart.md).

- [x] T006 [US1] The times of the 8 reminders, in `src/services/notifications/backupReminder.ts` (#131)
- [x] T007 [US1] Book, replace and cancel them, and choose the text, in `src/services/notifications/notifications.ts` (#131). A failed read cancelled them (Finding 4, T022), and "Delete account" didn't (Finding 1, T019)
- [x] T008 [US1] A tap opens the account and backup screen, in `src/features/notifications/NotificationsRunner.tsx` (#131)

---

## Phase 4: User Story 2 - Choose whether to get them (Priority: P1)

**Goal**: Nothing is sent without a yes.

**Independent Test**: Steps 2 and 3 of [quickstart.md](quickstart.md).

- [x] T009 [US2] Turn on and off, ask Android or open its settings, in `src/features/notifications/useNotifications.ts` (#131, #157). It opened them right after a final refusal too (Finding 3, T021)
- [x] T010 [US2] The switch in Settings, in `src/app/(app)/(tabs)/settings.tsx`, with a test in `tests/integration/settings/notifications-toggle.test.tsx` (#131 for the row, #148 for its words, #157 for the movement and the test)
- [x] T011 [US2] The sheet after the first new transaction, in `src/features/notifications/NotificationsAskSheet.tsx` and `src/features/transactions/useTransactions.ts`, with a test in `tests/integration/settings/notifications-ask-sheet.test.tsx` (#131, and #156 for the new look and the test)
- [x] T012 [US2] The update sheet waits while this one shows, in `src/features/updates/UpdateSheet.tsx`, with a test in `tests/integration/home/update-sheet.test.tsx` (#156)
- [x] T013 [US2] Android's prompt and settings don't count as leaving the app, in `src/features/notifications/useNotifications.ts` and `src/services/notifications/notifications.ts`, with `src/lib/systemScreen.ts` (#144)

---

## Phase 5: User Story 4 - Read nothing private on the lock screen (Priority: P1)

**Goal**: A notification says nothing about a person or an amount.

**Independent Test**: Step 1 of [quickstart.md](quickstart.md).

- [x] T014 [US4] Texts filled only with days, a version and a size, in `src/services/notifications/notifications.ts` and `src/i18n/locales/{ar,en}/settings.json` (#131), with a test since T025

---

## Phase 6: User Story 3 - Hear about a new version while the app is closed (Priority: P2)

**Goal**: One notification for each version.

**Independent Test**: Step 6 of [quickstart.md](quickstart.md).

- [x] T015 [US3] The daily check, in `src/services/notifications/updateCheckTask.ts` and `index.ts` (#131)
- [x] T016 [US3] Home's offer counts as announced, and a tap opens Home and checks again, in `src/features/notifications/NotificationsRunner.tsx` (#131)

---

## Phase 7: User Story 5 - Get them in the app's language (Priority: P2)

**Goal**: The texts and the names in Android's settings follow the app.

**Independent Test**: Step 7 of [quickstart.md](quickstart.md).

- [x] T017 [US5] Texts in `src/i18n/locales/{ar,en}/settings.json`, with the Arabic count form from `src/lib/countForm.ts` (#131)
- [x] T018 [US5] The channels are renamed with the language, in `src/features/notifications/NotificationsRunner.tsx`, and the daily check loads the saved language, in `src/services/notifications/updateCheckTask.ts` (#131)

---

## Phase 8: Follow-up, in #222

The details are in the spec's [Findings](spec.md#findings) and [decided changes](spec.md#decided-changes). Each fix comes with a test that fails without it. Removing notifications has its own file, `src/services/notifications/bookings.ts`, which `eraseDevice.ts` can load (research.md, 15).

### The findings

- [x] T019 Finding 1: "Delete account" cancels the booked reminders, removes the shown notifications and stops the daily check, in `src/services/backup/eraseDevice.ts` and `src/services/notifications/bookings.ts`, with tests in `tests/unit/notifications/reminders.test.ts`
- [x] T020 Finding 2: remove a shown reminder when nothing is waiting or the switch is turned off, and keep only the newest on screen, in `src/services/notifications/notifications.ts`, `bookings.ts` and, with the app closed, `updateCheckTask.ts`, with tests in `tests/unit/notifications/reminders.test.ts`. Two could still be on screen until the next daily check (T029)
- [x] T021 [P] Finding 3: a refusal just given doesn't open Android's settings and leaves the choice off, in `src/features/notifications/useNotifications.ts`, with tests in `tests/integration/settings/notifications-toggle.test.tsx`
- [x] T022 Finding 4: when the app can't tell whether changes are waiting, it leaves the reminders and the first date as they are, and for a closed notebook too, in `src/services/notifications/notifications.ts`, with tests in `tests/unit/notifications/reminders.test.ts`
- [x] T023 Finding 5: book again when a backup, a restore or a new link ends, in `src/features/notifications/NotificationsRunner.tsx`, which follows the backup state that each of them writes, with a test in `tests/integration/settings/notifications-runner.test.tsx`
- [x] T024 Finding 6: a tap doesn't open a second copy of a screen and isn't replayed, in `src/features/notifications/NotificationsRunner.tsx` and `openScreens.ts`, with tests in `tests/integration/settings/notifications-runner.test.tsx`
- [x] T025 Finding 7: tests for the times, the texts in both languages and the daily check, in `tests/unit/notifications/`, and for the taps, on the real navigator, in `tests/integration/settings/notifications-runner.test.tsx`

### The decided changes

- [x] T026 [US1] DC-001: every reminder comes at 20:00 local time, in `src/services/notifications/backupReminder.ts`, with tests in `tests/unit/notifications/backupReminder.test.ts` that include a change noticed after 20:00 and a clock change. The debug setting that shortens the 7 days still works, and doesn't wait for 20:00
- [x] T027 [US1] DC-002: with no account linked, weekly for the first 3 and then monthly; with one, every 7 days; after a sign-out the 3 count from that day. In `src/services/notifications/backupReminder.ts`, `notifications.ts` and `notificationPrefs.ts`, with tests in `tests/unit/notifications/`

### Never two on screen

- [x] T029 [US1] FR-010 and FR-012: book only the next reminder, under the id of the one on screen, and let the daily check book the one after it, in `src/services/notifications/notifications.ts` (`continueReminders`), `bookings.ts`, `backupReminder.ts`, `notificationPrefs.ts` (`plannedFrom`) and `updateCheckTask.ts`, with tests in `tests/unit/notifications/reminders.test.ts` that keep the app closed for months, hold the check back, and start from what 1.2.0 booked

### On a phone

- [ ] T028 Add to the tester's prompt: a reminder after a phone restart, a second reminder that takes the place of the first with the app closed, and both notifications on a released version, following [quickstart.md](quickstart.md) (Open question 1)

---

## What was tried on a phone

| Behaviour                                     | Status               | Source                                                |
| --------------------------------------------- | -------------------- | ----------------------------------------------------- |
| The backup reminder, in a debug build         | Seen                 | Owner, 2026-12-28: with the test setting of one minute |
| A reminder after a phone restart              | No test found        | Owner, 2027-01-02. From the library's code only       |
| Both notifications on the released 1.2.0      | No test found        | Owner, 2027-01-02                                     |
| The findings                                  | Not tried on a phone | 1, 3 and 4 by running the app's code with a simulated Android; the others by reading |
| The fixes and both changes (#222)             | Not tried on a phone | Automated tests only, with a simulated Android        |

## Dependencies & Execution Order

- T001 to T018 are done. Every story rests on the Setup and Foundational phases.
- T019 to T027 and T029 are in one pull request (#222).
- T019, T020, T022, T027 and T029 change `notifications.ts` and go in order.
- T026 comes before T027: both change `backupReminder.ts`.
- T023 and T024 both change `NotificationsRunner.tsx` and go in order.
- T025 comes after the others, so that its tests describe the finished behaviour.
- T028 comes last.
- T019 changes `eraseDevice.ts`, like task T024 of spec 016 and task T024 of spec 018. Whichever comes later starts from the others.

### Parallel example

T021 touches files that no other task changes, so it can be worked on beside any of them.

## Implementation Strategy

The feature is complete and released, so there was no first version to plan. #222 changes TypeScript only, so it can go out as a quick update on 1.2.0.
