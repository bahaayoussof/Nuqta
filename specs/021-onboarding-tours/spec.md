# Feature Specification: The app tour

**Feature Branch**: `feature/021-onboarding-tours` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "Write a retroactive spec for the in-app tours: when each tour shows, what marks it as seen, skip and replay from About, both languages and directions, large fonts and small screens, the back button, and what Delete account, a restore and a reinstall do to it."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `c0d9e0f` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers are in [Clarifications](#clarifications), and one of them is a [decided change](#decided-change). What isn't confirmed is in [Open questions](#open-questions). Bugs and gaps are in [Findings](#findings). All of them, and the decided change, were done afterwards in #220, and the requirements they touch now describe the app after it.

## Context

The first time Home shows, a short tour points at three things. The screen goes dark, one part stays lit with a ring around it, and a small card beside it explains it.

There is **one tour**, on Home. Versions 1.0.0 to 1.1.0 had a different Home tour and one more for each of the other four tabs. 1.2.0 (2027-01-01) replaced them all.

| Step | What is lit     | Title                 | Text                                                                             |
| ---- | --------------- | --------------------- | -------------------------------------------------------------------------------- |
| 1    | The summary     | "Owed and owing"      | "What people owe you and what you owe them, added up for you."                   |
| 2    | The add button  | "Add from here"       | "A transaction, a person or an occasion, or import your notebook from a sheet."  |
| 3    | The bar of tabs | "Your whole notebook" | "People, transactions and occasions. Search inside any of them by name or note." |

The Arabic texts say the same.

**Out of scope**: "What's new" after an update (spec 017), the first step on an empty Home, and the soft rings around the add button of an empty list. The rings have their own marks, which the tour doesn't touch.

### Changes covered

| Change | Merged     | What it brought                                                                                   |
| ------ | ---------- | ------------------------------------------------------------------------------------------------- |
| #44    | 2026-12-17 | Swiping follows the reading direction. The first tours came just before it (`f8526f1`, `7df54f1`) |
| #45    | 2026-12-17 | The first step points at the new summary                                                          |
| #106   | 2026-12-24 | The tour waits for "What's new"                                                                   |
| #148   | 2026-12-28 | One tour of three steps, no "Skip" on the last, and the link moves to About                       |
| #165   | 2026-12-29 | The lit part is measured again once the screen has finished sliding                               |
| #220   | Not merged | Findings 1 to 7 and DC-001                                                                        |

### Reasons found in the history

- **No "Skip" on the last step**: it did the same as "Done" (`fbb4d06`).
- **The ring takes in the whole summary**: before, its title was left outside (`fbb4d06`).
- **The swipe differs by language**: each follows its reading direction (#44).
- **If the phone's storage can't be read, the tour counts as seen**, so that it never nags (`src/features/onboarding/SectionTour.tsx:18`).

No reason was found for going from many tours to one, or for Back doing nothing.

## Clarifications

### Session 2027-01-02

The owner approved this spec and answered its four questions. The app's code was changed afterwards, in #220.

- Q: Was the new tour tried on a phone? → A: Yes, on 2026-12-28, in a debug build, in Arabic at the normal font size: the 3 steps and the replay from About passed. The largest font, a small screen and a screen reader were never tried (Open question 1).
- Q: Should the tour show to someone who just restored a backup on a new phone? → A: Yes, as today.
- Q: Should Back do something? → A: Yes, the same as "Skip". A decided change.
- Q: When are the findings fixed? → A: All 7, and the change to Back, in one small later pull request.

### Decided change

Done in #220, with FR-002 and FR-005.

- **DC-001**: Back MUST do the same as "Skip", on every step: close the tour and mark it as seen. Before, it did nothing.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Learn the app on the first open (Priority: P1)

A new user reaches Home and sees in three steps where things are.

**Why this priority**: It is the whole feature.

**Independent Test**: On a fresh install, pass the start screen. The tour shows over Home. Go to the last step and tap "Done". Close the app and open it: the tour doesn't show.

**Acceptance Scenarios**:

1. **Given** the tour was never finished, **When** Home shows with its data read, **Then** the tour starts at step 1.
2. **Given** "What's new" is open, **When** Home shows, **Then** the tour waits until it closes.
3. **Given** any step but the last, **When** the user taps "Skip", **Then** the tour closes and doesn't show again.
4. **Given** the last step, **When** the user taps "Done", **Then** the same happens. There is no "Skip" on it.
5. **Given** the tour is open, **When** the user taps the dark area or the lit part, **Then** nothing happens.
6. **Given** the app is closed in the middle of the tour, **When** it opens again, **Then** the tour starts from step 1.
7. **Given** any step, **When** the user goes back, **Then** the tour closes and doesn't show again, as with "Skip".
8. **Given** the backup conflict is open, **When** Home shows, **Then** the tour waits until it is answered or put off.
9. **Given** step 2 scrolled Home to its end, **When** the tour ends, **Then** Home is back at its top.

---

### User Story 2 - See it again (Priority: P2)

A user taps "App tour" in About, and the tour shows again on Home.

**Why this priority**: It is only needed by someone who skipped it or wants it back.

**Independent Test**: Tap "App tour" in About. Home opens and the tour starts.

**Acceptance Scenarios**:

1. **Given** the tour was seen, **When** the user taps "App tour", **Then** Home opens and the tour starts at step 1.
2. **Given** it was replayed, **When** the user taps "Done" or "Skip", **Then** it is marked as seen again.

---

### User Story 3 - Follow it in either language, on any phone (Priority: P2)

**Why this priority**: A tour that points at the wrong place or can't be read is worse than none.

**Independent Test**: Replay the tour in Arabic and in English, with the phone's normal and largest font.

**Acceptance Scenarios**:

1. **Given** Arabic, **When** the user swipes the card to the right, **Then** the next step comes in from the left. In English, a swipe to the left brings the next step from the right.
2. **Given** the last step, **When** the user swipes for the next one, **Then** nothing happens: a swipe never closes the tour.
3. **Given** a lit part with no room below it, **When** the step shows, **Then** the card goes above it.
4. **Given** no room above or below, **When** the step shows, **Then** the card keeps its whole text and covers a little of the lit part, on the side with more room. If it is taller than the screen, its text scrolls and its buttons stay in view.
5. **Given** a screen reader is on, **When** a step shows, **Then** it says the step's number, its title and its text, such as "Step 2 of 3".
6. **Given** the phone's "remove animations" setting is on, **When** the step changes, **Then** the card and the dots don't slide.

---

### Edge Cases

- **"Delete account"**: the mark goes with the rest, so the tour shows again after the next start.
- **Reinstall, or a new phone**: the mark is only on the phone, and Android doesn't back it up. The tour shows again.
- **Restore**: a backup doesn't hold the mark, so a restore doesn't change it. On a new phone the tour shows over the restored notebook, and the owner wants it to stay so.
- **Sign-out from Google**: no change.
- **Update from an older version**: someone who finished or skipped the old Home tour doesn't see the new one.
- **Home can't read its data**: the tour waits. An update offer doesn't wait for it then.
- **The user leaves Home while it is open**, such as by tapping a notification: it closes, and starts again from step 1 on return.
- **The backup conflict appears while it is open**: it closes, and starts again from step 1 once the conflict is answered or put off.
- **The lit part can't be found**: the card shows in the middle, with nothing lit.
- **The mark can't be saved**: the tour shows again at the next start.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The tour MUST show on Home, once its data is read, until the user finishes or skips it.
- **FR-002**: "Done", "Skip" and Back MUST each mark it as seen, on this phone. Nothing else does.
- **FR-003**: Every step but the last MUST offer "Skip".
- **FR-004**: The tour MUST wait for the backup conflict and for "What's new". The update offer, and the words beside the add button, MUST wait for the tour.
- **FR-005**: Only the card's buttons and a swipe on it MUST move the tour. Back MUST do the same as "Skip" on every step. Taps elsewhere MUST do nothing.
- **FR-006**: "App tour" in About MUST clear the mark and open Home.
- **FR-007**: The card MUST NOT cover the lit part while there is room for both. A step's text MUST NOT be cut at any font size.
- **FR-008**: Texts, the card's layout, the swipe and the slide MUST follow the app's language.
- **FR-009**: "Delete account" MUST clear the mark. A restore, a merge and a sign-out MUST NOT change it.
- **FR-010**: If the mark can't be read, the tour MUST NOT show.
- **FR-011**: A screen reader MUST hear each new step with its number.
- **FR-012**: The card and the dots MUST NOT slide while the phone's "remove animations" setting is on.
- **FR-013**: Home MUST be at its top when the tour ends.

### Key Entities

- **The mark**: whether the Home tour was finished or skipped. It is kept on the phone, outside the notebook and the backup.

## Success Criteria _(mandatory)_

These outcomes were written from the finished feature. No targets were recorded when it was built.

- **SC-001**: A new user can finish the tour in 3 taps, or leave it in 1.
- **SC-002**: Once finished or skipped, it never shows by itself again on that install, unless the account is deleted.
- **SC-003**: In both languages, each step lights the part its text describes.
- **SC-004**: Every step can be read in full at the phone's largest font.

## Assumptions

- The phone is held upright: the app doesn't turn.
- The text grows with the phone's font size, and no limit is set on it.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). One remains:

1. **Can the tour be followed with the largest font, on a small screen and with a screen reader?** None of the three was ever tried. They go into the tester's prompt, together with the fixes (#220).

## Findings

Found by reading the code. Finding 3 was also confirmed on 2027-01-02 by running the app's own code with a simulated phone. None was tried on a phone. They are ordered by harm. The owner decided to fix all of them in one small later pull request, and #220 did. Each is described as it was, with the file and line numbers of `c0d9e0f`.

1. **With a very large font, a step's text can be cut, with no way to read the rest.** When the card fits neither above nor below the lit part, its text is cut to two lines (`src/features/onboarding/CoachMark.tsx:171`). The card doesn't scroll. This needs a small screen and a large font together; from the sizes in the code, step 1 is the likely one. **Fixed in #220**: the card now keeps its whole text.
2. **A screen reader isn't told where the tour is.** The dots that show the step are hidden from it, and no words replace them (`CoachMark.tsx:400`). Nothing in the code announces a new step or moves to its title. **Fixed in #220**: each step is announced with its number, and the title carries the number too.
3. **The tour can show together with the backup conflict.** "What's new" and the update offer wait for that sheet, which asks for a decision. The tour doesn't (`SectionTour.tsx:81`). It needs an unfinished tour and a conflict at the same moment, so it is rare. **Fixed in #220**: the tour now waits for that sheet.
4. **Home stays scrolled down after the tour.** Step 2 scrolls Home to its end, and nothing scrolls it back. With a few transactions, the summary can be off the screen when the tour closes. **Fixed in #220**: Home goes back to its top when the tour ends.
5. **The phone's "remove animations" setting is ignored.** The card still slides and the dots still move. The tabs, the add button's rings and the first step on Home follow the setting. **Fixed in #220**: nothing in the tour slides while the setting is on.
6. **The tour's own rules have little test coverage.** The swipe, the card's place, the buttons, the wait for "What's new" and the link in About have tests. No test checks that "Done" or "Skip" saves the mark, that Back does nothing, or which three parts are lit. **Fixed in #220**: tests now cover the mark, Back and the three lit parts.
7. **Old words in the code.** A comment in About still says that every section's tour shows again (`src/app/(app)/about.tsx:46`). The marks of the four removed tours stay on phones that had them. Neither does any harm. **Fixed in #220**: the comment is corrected. The old marks were left: nothing reads them.
