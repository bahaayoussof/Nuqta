---
description: 'Task list for 021 The app tour (retroactive)'
---

# Tasks: The app tour

**Input**: Design documents from `specs/021-onboarding-tours/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [quickstart.md](quickstart.md)

> **Retroactive task list.** Tasks T001 to T009 describe work that is already on `master` at `c0d9e0f`. `[x]` means the code exists. It does not mean the behaviour was tried on a phone. T010 to T017, which the owner chose on 2027-01-02, were done afterwards in #220, with their tests run. They are not yet tried on a phone. T018 stays open until the tester runs it.

**Tests**: The test files named here exist, unless a task says that it adds one.

## Format: `[ID] [P?] [Story] Description with file path (change)`

- **[P]**: different files, and no dependency on an unfinished task. It is used only on open tasks.
- **[Story]**: US1 the first open, US2 see it again, US3 either language and any phone.

---

## Phase 1: Foundational

There was no setup: the tour needed no new package.

- [x] T001 The dark layer, the ring and the card, in `src/features/onboarding/CoachMark.tsx`, with a test in `tests/unit/onboarding/backdropPath.test.ts` (`f8526f1`, `6a9f57a`)
- [x] T002 The mark, and when to show, in `src/features/onboarding/SectionTour.tsx` (`f8526f1`, `7df54f1`). `src/services/backup/eraseDevice.ts` clears it with the rest

---

## Phase 2: User Story 1 - Learn the app on the first open (Priority: P1)

**Goal**: Three steps on Home, once.

**Independent Test**: Steps 1 to 4 of [quickstart.md](quickstart.md).

- [x] T003 [US1] The three steps, in `src/features/onboarding/HomeTour.tsx` and `src/app/(app)/(tabs)/index.tsx` (#148)
- [x] T004 [US1] No "Skip" on the last step, in `src/features/onboarding/CoachMark.tsx`, with a test in `tests/unit/onboarding/coachMarkButtons.test.tsx` (#148)
- [x] T005 [US1] Wait for "What's new", in `src/features/onboarding/SectionTour.tsx`, with a test in `tests/unit/onboarding/tourWaits.test.tsx` (#106)
- [x] T006 [US1] The update offer and the words beside the add button wait for the tour, in `src/features/updates/UpdateSheet.tsx` and `src/features/home/useAddFromHere.ts`, with tests in `tests/integration/home/update-sheet.test.tsx` and `tests/integration/home/add-from-here.test.tsx` (#136, #164)

---

## Phase 3: User Story 2 - See it again (Priority: P2)

**Goal**: One tap in About.

**Independent Test**: Step 5 of [quickstart.md](quickstart.md).

- [x] T007 [US2] "App tour", in `src/app/(app)/about.tsx`, with a test in `tests/integration/settings/settings-screen.test.tsx` (#148; in Settings before it)

---

## Phase 4: User Story 3 - Follow it in either language, on any phone (Priority: P2)

**Goal**: The right place, the right direction, and text that can be read.

**Independent Test**: Steps 6 and 7 of [quickstart.md](quickstart.md).

- [x] T008 [US3] The swipe and the slide follow the language, in `src/features/onboarding/CoachMark.tsx`, with a test in `tests/unit/onboarding/swipeDirection.test.ts` (#44), and the texts in `src/i18n/locales/{ar,en}/home.json` (#148)
- [x] T009 [US3] The card stays off the lit part, and the part is measured again after the screen slides, in `src/features/onboarding/CoachMark.tsx` (`f8526f1`, #165)

---

## Phase 5: Follow-up, in one small pull request on another branch

Done in #220, not on `feature/021-onboarding-tours`. The details are in the spec's [Findings](spec.md#findings) and [decided change](spec.md#decided-change). Each fix has a test that fails without it.

- [x] T010 Finding 1 (FR-007, SC-004): a step's whole text can be read at any font size, in `src/features/onboarding/CoachMark.tsx`, with tests in `tests/unit/onboarding/coachMarkSteps.test.tsx` and `backdropPath.test.ts`
- [x] T011 Finding 2 (FR-011): a screen reader hears each new step and its number, in `src/features/onboarding/CoachMark.tsx` and `src/i18n/locales/{ar,en}/home.json`, with a test in `tests/unit/onboarding/coachMarkSteps.test.tsx`
- [x] T012 Finding 3 (FR-004): the tour waits for the backup conflict, in `src/features/onboarding/SectionTour.tsx`, with a test in `tests/unit/onboarding/tourWaits.test.tsx`
- [x] T013 Finding 4 (FR-013): Home goes back to its top when the tour ends, in `src/features/onboarding/SectionTour.tsx`, with a test in `tests/unit/onboarding/homeTour.test.tsx`
- [x] T014 Finding 5 (FR-012): no sliding when the phone's "remove animations" setting is on, in `src/features/onboarding/CoachMark.tsx`, with a test in `tests/unit/onboarding/coachMarkSteps.test.tsx`
- [x] T015 Finding 6 (FR-002, SC-003): tests for saving the mark and for the three parts, in `tests/unit/onboarding/homeTour.test.tsx`
- [x] T016 [P] Finding 7: correct the old comment, in `src/app/(app)/about.tsx`. The old marks can stay: nothing reads them
- [x] T017 [US1] DC-001 (FR-002, FR-005): Back does the same as "Skip" on every step, in `src/features/onboarding/CoachMark.tsx`, with tests in `tests/unit/onboarding/coachMarkSteps.test.tsx` and `homeTour.test.tsx`
- [ ] T018 Add to the tester's prompt: the tour with the largest font, on a small screen and with a screen reader, following steps 7 and 8 of [quickstart.md](quickstart.md) (Open question 1)

---

## What was tried on a phone

| Behaviour                                         | Status               | Source                                                             |
| ------------------------------------------------- | -------------------- | ------------------------------------------------------------------ |
| The 3 steps, and the replay from About            | Passed               | Owner, 2026-12-28: debug build, in Arabic, at the normal font size |
| The largest font, a small screen, a screen reader | Never tried          | Owner, 2027-01-02                                                  |
| English                                           | No test found        | No commit or pull request says so                                  |
| The fixes of #220                                 | Not tried on a phone | The steps are written for the tester (T018)                        |

## Dependencies & Execution Order

- T001 to T017 are done.
- T010, T011, T014 and T017 change `CoachMark.tsx` and go in order. T012 and T013 change `SectionTour.tsx` and go in order.
- T010 to T018 ship in one pull request. T015 comes after the other changes to the tour, and T018 comes last.

### Parallel example

T016 touches a file that no other task changes, so it can be done beside any of them.

## Implementation Strategy

The feature is complete and released, so there is no first version to plan. In the later pull request, T010 and T011 come first: they decide whether some users can follow the tour at all.
