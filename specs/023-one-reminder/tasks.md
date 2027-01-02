# Tasks: One backup reminder on screen

**Input**: Design documents from `specs/023-one-reminder/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/reminder-ids.md](contracts/reminder-ids.md), [quickstart.md](quickstart.md)

**Status**: Every task is open. None starts before the owner approves the spec, the plan and these tasks (constitution, Principle I).

**Tests**: Automated for the TypeScript side and the shared ids. Jest can't run Kotlin, so the native side is checked on an emulator and a phone.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no open dependency)
- **[Story]**: the user story the task serves

## Phase 1: Setup

**Purpose**: Show that the module compiles against the library before anything is built on it (plan, Risks)

- [ ] T001 Create the module in `modules/backup-reminder/`: `package.json`, `expo-module.config.json` and `android/build.gradle`, modelled on `modules/device-id/`. In `build.gradle`, add `compileOnly "host.exp.exponent:expo.modules.notifications:<version>"`, with the version read from the library's own `package.json`
- [ ] T002 Add `modules/backup-reminder/android/src/main/java/expo/modules/nuqtabackupreminder/NuqtaNotificationsService.kt`, a subclass of the library's `NotificationsService` that changes nothing yet, and build a debug APK. If it doesn't compile, stop and go back to research.md, 2

**Checkpoint**: A debug APK with the empty subclass builds

---

## Phase 2: Foundational

**Purpose**: The ids both sides agree on

- [ ] T003 In `src/services/notifications/backupReminder.ts`, add the shared id `backup-reminder`, make `reminderId` give `backup-reminder-ahead-1` … `-8`, and add the earlier ids `backup-reminder-1` … `-8`. Correct the comment that says released builds use the same ids
- [ ] T004 Hold the same prefix `backup-reminder-`, the shared id and the eight earlier ids as constants in `NuqtaNotificationsService.kt`
- [ ] T005 [P] Write `tests/unit/notifications/nativeIds.test.ts`: read the Kotlin file as text and compare its ids with the TypeScript ones. Check too that every booking id starts with the prefix, and that the shared id and `update-<version>` don't

**Checkpoint**: The ids are the same on both sides, and a test holds them together

---

## Phase 3: User Story 1 - See one reminder, the latest (Priority: P1)

**Goal**: A reminder that comes takes the place of the one on screen, with the app closed and offline

**Independent Test**: quickstart.md, 1 to 5 and 7

### Tests for User Story 1

- [ ] T006 [US1] Make the simulated Android in `tests/mocks/notifications.ts` show a backup reminder under the shared id, as our receiver does, and leave every other id as it is
- [ ] T007 [P] [US1] Update the ids in `tests/unit/notifications/backupReminder.test.ts`. The times and the days it expects must not change (FR-004)
- [ ] T008 [US1] In `tests/unit/notifications/reminders.test.ts`, test that after all eight have come there is one on screen with the last day count, that each came at its own time, and that "new version" stays beside it

### Implementation for User Story 1

- [ ] T009 [US1] In `NuqtaNotificationsService.kt`, return a presentation delegate of ours from `getPresentationDelegate`. Its `presentNotification` shows a backup reminder as a copy under the shared id, with the same text, channel, number and hidden `target`. It passes any other notification on untouched, and stores and logs nothing
- [ ] T010 [US1] Declare the receiver in `modules/backup-reminder/android/src/main/AndroidManifest.xml` for `expo.modules.notifications.NOTIFICATION_EVENT`, with the default priority and `exported="false"`
- [ ] T011 [US1] In `src/services/notifications/bookings.ts`, count the shared id as a reminder on screen, and rewrite the comment of `keepNewestReminder`: several can now be there only from an earlier version
- [ ] T012 [US1] On an emulator, run quickstart.md, 1 to 5 and 7, in airplane mode, counting with `adb shell dumpsys notification --noredact` (SC-001). Compare the days with SC-002

**Checkpoint**: One reminder on screen on a fresh install

---

## Phase 4: User Story 2 - Update from 1.2.0 without a pile or a wrong reminder (Priority: P1)

**Goal**: What the earlier version booked or left on screen ends as one reminder, and nothing comes at an old time once the app was opened

**Independent Test**: quickstart.md, 8

### Tests for User Story 2

- [ ] T013 [US2] In `tests/unit/notifications/reminders.test.ts`, start with bookings and shown reminders under the earlier ids. Test that the first booking cancels the earlier ones, and that the newest shown one alone stays

### Implementation for User Story 2

- [ ] T014 [US2] In `src/services/notifications/bookings.ts`, cancel the earlier ids with the new ones, and count them as reminders on screen
- [ ] T015 [US2] In `NuqtaNotificationsService.kt`, remove the eight earlier ids from the screen before a backup reminder shows
- [ ] T016 [US2] On an emulator, install a build from `6072263`, then the new one over it, and run quickstart.md, 8 (SC-003, SC-004). Compare `adb shell dumpsys alarm` before and after, to confirm what research.md, 4 expects of the old alarms. Correct research.md if it differs

**Checkpoint**: Stories 1 and 2 work. Together they are the least that can ship

---

## Phase 5: User Story 3 - Take the one on screen away (Priority: P2)

**Goal**: Everything that removes a reminder today still does

**Independent Test**: quickstart.md, 6

- [ ] T017 [US3] In `tests/unit/notifications/reminders.test.ts`, test that a backup that took everything, the switch and "Delete account" each remove the one under the shared id and every booking, new or earlier. The code is T011 and T014
- [ ] T018 [US3] On an emulator, run quickstart.md, 6

**Checkpoint**: All stories work

---

## Phase 6: Polish and release checks

- [ ] T019 [P] Add ADR-034 to `specs/decisions.md`: our receiver in front of the library's, why, and that it is checked again at each upgrade of `expo-notifications`
- [ ] T020 [P] In `specs/020-notifications/`, close KI-001 in `spec.md` with its edge case and FR-012, and update the ids and the limit in `plan.md`, `research.md`, `data-model.md`, `quickstart.md`, `tasks.md` and `contracts/notification-content.md`
- [ ] T021 Run `npm run typecheck`, `npm run lint` and `npm test`
- [ ] T022 Compare the runtime of this branch with the one of 1.2.0 (`npx expo-updates runtimeversion:resolve --platform android`). They must differ (SC-005, FR-010)
- [ ] T023 Check that the merged manifest asks for no permission that 1.2.0 doesn't (FR-009)
- [ ] T024 Run quickstart.md, 1, 4 and 8 with a release APK, when the owner asks for that build. The debug setting does nothing there, so move the phone's clock instead
- [ ] T025 The owner runs quickstart.md on a phone

---

## Dependencies

- T001 → T002 → everything else
- T003 and T004 → T005 and all stories
- **US1**: T006 → T008; T009 and T010 → T012; T011 before T012
- **US2**: after US1, in the same files. T013 → T014; T014 and T015 → T016
- **US3**: after T011 and T014
- **Polish**: after the stories. T024 and T025 come last

Tests are written first and must fail before their code: T006 to T008 before T011, and T013 before T014.

## Parallel example

- After T004: T005 and T007, in separate files
- T009 and T010 (native) beside T006 to T008 and T011 (TypeScript)
- T019 beside T020

## Implementation strategy

1. T001 and T002 first. They answer the one question that could change the plan.
2. US1 and US2 ship together: without US2, a phone that updates could show a reminder on the wrong day.
3. Merge only when the next APK is being prepared, and after #222. Once this is on `master`, a quick update from `master` no longer reaches phones on 1.2.0.
4. Each commit, push, PR and build waits for the owner's request.
