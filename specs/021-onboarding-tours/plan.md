# Implementation Plan: The app tour

**Branch**: `feature/021-onboarding-tours` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/021-onboarding-tours/spec.md`, approved by the owner on 2027-01-02.

> **Retroactive plan.** The feature was built before this plan. It describes how the code works on `master` at `c0d9e0f`, not work to be done. The follow-up at the end was done afterwards (#220), and the tables below describe the code after it. The choices behind the code are in [research.md](research.md).

## Summary

Three small files. One names the three steps, one decides whether to show them and keeps the mark, and one draws the dark layer, the ring and the card.

| Topic             | How it works today                                                                                                                                    | Where                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| The steps         | The summary, the add button and the bar of tabs                                                                                                       | `src/features/onboarding/HomeTour.tsx`                                                                          |
| Whether to show   | Home is in front, its data is read, the mark is missing, and the backup conflict and "What's new" are closed                                          | `src/features/onboarding/SectionTour.tsx`                                                                       |
| The mark          | One entry on the phone, [data-model.md](data-model.md)                                                                                                | `SectionTour.tsx`, `useTourDone`, `useSetTourDone`                                                              |
| The lit part      | Measured on the screen when a step starts, and again after 350 ms                                                                                     | `src/features/onboarding/CoachMark.tsx`                                                                         |
| The card's place  | Below the lit part, or above, or with no room for either, whole on the roomier side and over a little of it; taller than the screen, its text scrolls | `CoachMark.tsx`, `placeDialog`                                                                                  |
| Direction         | The swipe and the slide follow the app's language                                                                                                     | `CoachMark.tsx`, `swipeStep`, `slideFrom`                                                                       |
| Screen reader     | Each step is announced once it is in place, and its title carries its number                                                                          | `CoachMark.tsx`                                                                                                 |
| The end           | Done, "Skip" or Back: the mark is set and Home goes to its top                                                                                        | `SectionTour.tsx`, `CoachMark.tsx`                                                                              |
| Replay            | "App tour" clears the mark and opens Home                                                                                                             | `src/app/(app)/about.tsx`, `useResetTours`                                                                      |
| What waits for it | The update offer, the words beside the add button and the first step on an empty Home                                                                 | `src/features/updates/UpdateSheet.tsx`, `src/features/home/useAddFromHere.ts`, `src/app/(app)/(tabs)/index.tsx` |
| "Delete account"  | Every saved entry goes but the language and the appearance                                                                                            | `src/services/backup/eraseDevice.ts`                                                                            |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.3, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: None for the tour alone. It draws with `react-native-svg`, which the app already uses.

**Storage**: One entry on the phone, outside the notebook

**Testing**: Jest. Each fix of #220 has a test that fails without it.

**Target Platform**: Android 7 and later, held upright

**Project Type**: Mobile app (one Expo project, `src/` and `tests/`)

**Performance Goals**: None recorded

**Constraints**: No native code, so a change can go out in a quick update

**Scale/Scope**: 3 files, 1 tour, 3 steps

## Constitution Check

_Checked on 2027-01-02 against constitution 2.2.0, after the fact, and again after the documents below were written. The result was the same._

| Principle               | Status                | Notes                                                                                   |
| ----------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Not met when built    | The feature shipped without a spec, plan or tasks. Spec 021 records it afterwards.      |
| II. Simplicity          | Met                   | 1.2.0 went from five tours to one. The code can still hold several, which nothing uses. |
| III. Domain Correctness | Not applicable        | It doesn't touch money or records.                                                      |
| IV. Security            | Met                   | It keeps only whether it was seen.                                                      |
| V. Design System        | Met                   | It uses the shared button, colours and text styles.                                     |
| VI. Arabic/RTL          | Met                   | Texts, layout, swipe and slide follow the language.                                     |
| VII. Tests              | Met                   | The required kinds of test don't apply. Saving the mark has a test since #220.          |
| VIII. Boundaries        | Met                   | A feature folder that Home and About use.                                               |
| IX. Scope               | Met                   | Nothing leaves the phone.                                                               |
| X. Agent Safety         | Met for this document | Documentation only.                                                                     |

## Project Structure

### Documentation (this feature)

```text
specs/021-onboarding-tours/
├── spec.md
├── plan.md                       # this file
├── research.md                   # the choices and their sources
├── data-model.md                 # the mark
├── quickstart.md                 # how to check it
├── checklists/requirements.md    # the spec's own quality check
├── checklists/tour.md            # for the reviewer
└── tasks.md
```

There is no `contracts/` folder: the tour talks to nothing outside the app.

### Source Code (repository root)

```text
src/features/onboarding/
├── HomeTour.tsx                          # the three steps
├── SectionTour.tsx                       # when to show, and the mark
├── CoachMark.tsx                         # the dark layer, the ring and the card
└── useAddHint.ts                         # the rings on an empty list's add button: not part of the tour
src/app/(app)/(tabs)/index.tsx            # Home holds the tour
src/app/(app)/about.tsx                   # "App tour"
src/components/BottomNavigation.tsx       # the third step's target
src/i18n/locales/{ar,en}/home.json        # the texts, under `tour`

tests/unit/onboarding/                    # the steps, the mark, the swipe, the place, the buttons, the wait
tests/integration/settings/settings-screen.test.tsx   # "App tour"
tests/integration/home/                   # what waits for the tour
```

**Structure Decision**: One feature folder. Home passes the parts to light, because only it knows them.

## Complexity Tracking

| Deviation                         | Why it exists   | Simpler alternative           |
| --------------------------------- | --------------- | ----------------------------- |
| Principle I: built without a spec | No reason found | None now; spec 021 records it |

## Follow-up (done in #220)

These are the owner's decisions of 2027-01-02. The tasks are in [tasks.md](tasks.md).

- **One small pull request**: Findings 1 to 7, and Back acting like "Skip" (DC-001). Done with no native code, so it can go out in a quick update.
- **For the tester, with the fixes**: the largest font, a small screen and a screen reader (spec, Open question 1).
