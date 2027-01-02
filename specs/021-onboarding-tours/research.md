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

## 6. Decided on 2027-01-02, not built yet

- **Decision**: Back acts like "Skip" (DC-001).
- **Rationale**: The owner's decision. No reason was recorded with it.
- **Alternatives considered**: Doing nothing, as today.
