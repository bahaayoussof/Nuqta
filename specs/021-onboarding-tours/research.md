# Research: The app tour

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** Reasons come from commits, pull requests and code comments. "None recorded" means no source names another option or a reason.

## 1. One short tour, on Home

- **Decision**: Three steps on Home, in place of a tour on each tab.
- **Rationale**: None recorded. The comment says only that it takes their place (`HomeTour.tsx:15`).
- **Alternatives considered**: A tour for each tab, which is how it was until 1.1.0.

## 2. The same mark as the old Home tour

- **Decision**: The mark keeps its old name, so someone who saw the old Home tour doesn't see the new one.
- **Rationale**: Stated as the behaviour, with no reason (`89d3146`, #148). About can replay it.
- **Alternatives considered**: None recorded.

## 3. "Skip" and "Done" both count as seen

- **Decision**: One mark for both.
- **Rationale**: None recorded.
- **Alternatives considered**: None recorded.

## 4. The tour's own drawing

- **Decision**: The app draws the dark layer, the ring and the card itself.
- **Rationale**: None recorded.
- **Alternatives considered**: None recorded.

## 5. Waiting for "What's new"

- **Decision**: The tour starts after that sheet closes.
- **Rationale**: The first open after an update can have both to show, and the sheet comes first (`tests/unit/onboarding/tourWaits.test.tsx`).
- **Alternatives considered**: None recorded.

## 6. Back (decided on 2027-01-02, built in #220)

- **Decision**: Back acts like "Skip" (DC-001).
- **Rationale**: The owner's decision. No reason was recorded with it.
- **Alternatives considered**: Doing nothing, as it did until then.

## 7. A step that fits on neither side of the lit part (#220)

- **Decision**: The card keeps its whole text and covers a little of the lit part, on the side with more room. Only a card taller than the screen scrolls.
- **Rationale**: Everything can be read at once, with nothing to discover. The look at the normal font size doesn't change.
- **Alternatives considered**: Scrolling the text inside the room that is left. It hides most of the text behind a gesture that nothing shows.

## 8. What a screen reader hears (#220)

- **Decision**: The step is announced, and the reader's focus is left where it is.
- **Rationale**: The focus stays on "Next", so the next step is one double tap away.
- **Alternatives considered**: Moving the focus to the title, which puts "Skip" and "Next" after it on every step.
