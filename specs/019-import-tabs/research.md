# Research: Import every tab, and people with no amount

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

## 1. Telling a data tab from the rest

- **Decision**: a data tab is one where the import's own column detection finds a name and a "paid" or "received" column, and at least one row has a name.
- **Rationale**: it is the test the columns step already uses to go on, so a ticked data tab never needs work.
- **Alternatives considered**: asking about every tab. The owner turned it down: the app should read them all.

## 2. Tabs whose headers aren't known

- **Decision**: listed when one column holds words and another, whose header isn't a total, holds only numbers with at least one above zero.
- **Rationale**: a list of gifts with other headers looks like this, and a cover of words and mixed values doesn't. A wrong guess costs an unticked card.
- **Alternatives considered**: not listing them. The data would go missing unseen. Listing every tab would bring the cover back.

## 3. Finding a summary

- **Decision**: by name, by having amounts only under total headers, or by paid and received both equal to the sum of the other data tabs. With a single other tab, equal totals also need fewer rows and no name of its own.
- **Rationale**: with two or more other tabs, an equal sum on both sides is very unlikely by chance. With one, two short tabs can be equal by chance.
- **Alternatives considered**: by name only. A summary called "Sheet3" would then count all the money twice.

## 4. Different headers

- **Decision**: group tabs by their headers, folded (Arabic letter forms, case, spaces) and in order. One group is drawn as today.
- **Rationale**: column meanings are held by position. Two tabs can share them only when position and header agree.
- **Alternatives considered**: matching by header whatever the order. It saves the user nothing, because known headers are matched already.

## 5. Row ids across tabs

- **Decision**: add the last line of the tabs before it to each tab's line numbers.
- **Rationale**: review rows and occasions are both keyed by line, and the line is never shown. The first tab keeps its numbers.
- **Alternatives considered**: a tab id beside the line, which would change every signature that takes a line.

## 6. A person with no amount

- **Decision**: a review row marked `settled`, saved through the existing list of people with no transactions.
- **Rationale**: the row can be ticked, edited and turned into a transaction by the code that exists, and the save already makes each name once.
- **Alternatives considered**: a transaction of zero. The app's own smallest amount rules it out, and it would show in the person's history.

## 7. Nuqta's own people with no transactions

- **Decision**: they become rows of the same group.
- **Rationale**: until now only the line above the button told the user about them. With that line gone, they would be added unseen.
- **Alternatives considered**: keeping the line for this case. The owner asked for it to go.

## 8. A title above a table with no headers

- **Decision**: a line with one filled cell, above the first line that has more, starts unticked.
- **Rationale**: it is nearly always a title, but it can be a person with no amount. Unticked, it does no harm and isn't lost.
- **Alternatives considered**: dropping it, which could lose a person; or ticking it, which would make a person called "Ali's wedding 2024".
