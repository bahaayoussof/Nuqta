---
description: 'Task list for 022 Help, About and the privacy policy screen (retroactive)'
---

# Tasks: Help, About and the privacy policy screen

**Input**: Design documents from `specs/022-support-and-about/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T012 describe work that is already on `master` at `69b5e4c`. `[x]` means the code exists. It does not mean the behaviour was tried on a phone. T013 is done on this branch. The owner decided T014 to T022 on 2027-01-02, and they belong to other branches. T014 and T016 to T020 are done on `claude/project-thread-jaml25` (#223), in JavaScript only. T015 is dropped by the owner (spec, Clarifications and DC-002): it stays unchecked and struck through. T021 and T022 are open.

**Tests**: The test files named here exist, unless a task says that it adds one.

## Format: `[ID] [P?] [Story] Description with file path (change)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 write to the developer, US2 photos, US3 About, US4 the privacy policy.

---

## Phase 1: Setup

- [x] T001 Add the mail, photo and clipboard libraries, with the camera and the microphone turned off, in `package.json` and `app.json` (`7d99cf8`, #39)

There was no foundational work: no story needs another.

---

## Phase 2: User Story 1 - Write to the developer (Priority: P1)

**Goal**: An email that is ready to send.

**Independent Test**: Steps 1 to 4 of [quickstart.md](quickstart.md).

- [x] T002 [US1] The email's words, in `src/features/support/supportEmail.ts`, with a test in `tests/unit/support/supportEmail.test.ts` (`7d99cf8`, #39)
- [x] T003 [US1] Open the mail app, then a plain mail link, in `src/services/support/supportSender.ts`, with a test in `tests/unit/support/supportSender.test.ts` (`7d99cf8`, #39)
- [x] T004 [US1] The form and the "No mail app" sheet, in `src/app/(app)/support.tsx`, with a test in `tests/integration/support/support-screen.test.tsx` (`7d99cf8`, #39)
- [x] T005 [US1] "Contact" when the notebook doesn't open, in `src/features/startup/RecoveryActions.tsx`, with a test in `tests/integration/start/store-status.test.tsx` (`7a80e47`, #103)

---

## Phase 3: User Story 2 - Add photos (Priority: P2)

**Goal**: Up to five photos, each picked by the user.

**Independent Test**: Step 5 of [quickstart.md](quickstart.md).

- [x] T006 [US2] Up to five photos, each with a remove button, in `src/app/(app)/support.tsx`, with a test in `tests/integration/support/support-screen.test.tsx` (`a96a1e3`, `4b28627`, #39)
- [x] T007 [US2] No restart for an update while the picker is open, in `src/app/(app)/support.tsx` and `src/lib/systemScreen.ts` (#143)
- [x] T008 [US2] "Delete account" deletes the copies of picked photos, in `src/services/backup/eraseDevice.ts` (`83632ca`, #127)

---

## Phase 4: User Story 3 - See the version, the links and the credits (Priority: P2)

**Goal**: One page with what a user may be asked for.

**Independent Test**: Step 7 of [quickstart.md](quickstart.md).

- [x] T009 [US3] The page, its three buttons and the credits in a sheet, in `src/app/(app)/about.tsx`, `src/features/settings/AboutHero.tsx` and `src/lib/links.ts`, with a test in `tests/integration/settings/settings-screen.test.tsx` (#5, #119, #148, #182)
- [x] T010 [US3] The version and the update number, and copying them, in `src/app/(app)/about.tsx` and `src/features/updates/runningUpdate.ts`, with a test in `tests/integration/settings/about-update.test.tsx` (#105, #119, #121)

---

## Phase 5: User Story 4 - Read the privacy policy (Priority: P2)

**Goal**: The whole policy with no connection.

**Independent Test**: Step 8 of [quickstart.md](quickstart.md).

- [x] T011 [US4] The screen, in `src/app/(app)/privacy.tsx`, with a test in `tests/integration/settings/privacy-screen.test.tsx` (`0535423`, #39)
- [x] T012 [US4] The policy's text in both languages, in `src/features/settings/privacyPolicy.ts`, with a test in `tests/unit/settings/privacyPolicy.test.ts` (`0535423`, `4b28627`, #39)

---

## Phase 6: Documents, on this branch

- [x] T013 [US3] Finding 8: correct the description of About, in `specs/010-settings-screen/spec.md` and `specs/010-settings-screen/contracts/settings-ui.md`

---

## Phase 7: Follow-up, in one small pull request for the app (#223)

Done in #223, not on `feature/022-support-and-about`. The details are in the spec's [Findings](spec.md#findings) and [decided changes](spec.md#decided-changes).

- [x] T014 [US1] Finding 1, DC-001 (FR-008): on Android, back from the mail app always shows `settings:support.opened`, never `settings:support.sent`, and the message and the photos stay, in `src/services/support/supportSender.ts` and `src/app/(app)/support.tsx`. The tests in `tests/unit/support/supportSender.test.ts` must use Android's real answer, which is always "sent". When only a plain mail link worked, the text about adding the picture stays (FR-006)
- [ ] T015 [US2] Dropped by the owner on 2027-01-02 (DC-002): no new library, and photos go as the user picked them, in `src/app/(app)/support.tsx` (no change). Was: ~~remove every hidden detail, the place included, from each photo before it goes to the mail app, and keep the right rotation~~
- [x] T016 [US4] Finding 3, DC-003 (FR-015): name the name, the app's version, the Android version, the update number with the first 8 characters of its id, and the details a photo's file holds, which can't be seen before sending, in both languages, in `src/features/settings/privacyPolicy.ts`, with its date and a test in `tests/unit/settings/privacyPolicy.test.ts`, and correct the part on children. The name stays filled in
- [x] T017 [US1] Finding 4, DC-004 (FR-007): with no mail app, the button copies the whole message and the address, in `src/app/(app)/support.tsx`, with its texts in `src/i18n/locales/{ar,en}/settings.json`
- [x] T018 [US1] Finding 5, DC-005 (FR-017): the same sheet as the other forms before closing with something typed or picked, in `src/app/(app)/support.tsx`, with `src/components/DiscardSheet.tsx` and `src/hooks/useLeaveGuard.ts`. After DC-001 the message stays, so the sheet also shows when closing after the mail app
- [x] T019 [US2] Finding 6, DC-006 (FR-018): delete a photo's copy when it is removed from the form, and the rest when the form closes, in `src/app/(app)/support.tsx` and `src/features/support/pickedImages.ts`. Not on the way back from the mail app: the photos stay then, and the mail app may still be reading them
- [x] T020 [US1] Finding 7, DC-007 (FR-002): Android's own version (15, not 35) and the update number with the first 8 characters of its id, in `src/lib/phoneSystem.ts`, `src/features/support/supportEmail.ts` and `src/app/(app)/support.tsx`, and the Android version also in `src/features/startup/RecoveryActions.tsx`

---

## Phase 8: Outside the app's code

- [ ] T021 Add steps 1 to 3 of [quickstart.md](quickstart.md) to the tester's prompt: one real message with a picture to the support address, one try with no internet, and one on a phone with no mail app. Step 4 can go with them, now that T014 is done. Step 6 is left out, since T015 is dropped
- [ ] T022 The policy page on the website gets the same text as T016. A separate change, outside this repository

---

## What was tried on a phone

| Behaviour                                 | Status               | Source                            |
| ----------------------------------------- | -------------------- | --------------------------------- |
| Opening the mail app from the form        | Reached              | Owner, 2027-01-02                 |
| Sending a message, with photos or without | Never tried          | Owner, 2027-01-02                 |
| No internet, or no mail app               | Never tried          | Owner, 2027-01-02                 |
| About and the policy screen               | No test found        | No commit or pull request says so |
| The findings, and the fixes of #223       | Not tried on a phone | Spec                              |

## Dependencies & Execution Order

- T001 to T013 are done.
- T014, T017, T018, T019 and T020 change `support.tsx` and went in order. T015 is dropped.
- T016 came after T020: the policy names what is really sent, and ships in the same pull request.
- T021 can start now. T022 comes after T016.

### Parallel example

T021 changes no file of the app, so it can be done beside any of them.

## Implementation Strategy

The feature is complete and released, so there is no first version to plan. In #223, T014 came first: until it is released, users may wait for replies to messages that were never sent.
