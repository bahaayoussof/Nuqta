# Quickstart / Validation: Home Dashboard (008)

How to prove the feature works. Contracts: [contracts/home-ui.md](contracts/home-ui.md); derived data: [data-model.md](data-model.md).

## Prerequisites

- `npm install` done; Android phone or emulator (see auto-memory "Android emulator launch").
- A signed-in account. For SC-002, the large DEV test account (~2,007 transactions) already on the phone.

## Automated checks

```bash
npm test -- tests/unit/home tests/unit/lib/money.test.ts tests/unit/lib/dates.test.ts
npx tsc --noEmit
npx eslint .
```

Expected: all green. Unit cases listed in research R11 (direction both ways + settled, bigint exactness, 4-month window incl. year boundary and future dates, compact format thresholds, month names ar/en).

## Manual scenarios (release build on the phone)

| #   | Setup                           | Action                                                 | Expected                                                                                 | Spec           |
| --- | ------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------- |
| 1   | received 14,500 / paid 8,200    | open Home                                              | received 14,500, paid 8,200, **6,300 red, `عليك في المناسبات`**, no sign, no badge       | US1 #1, FR-004 |
| 2   | received 2,000 / paid 5,000     | open Home                                              | **3,000 green, `ليك في المناسبات`**                                                      | US1 #2         |
| 3   | received = paid, or new account | open Home                                              | no net number, only `ملكش فلوس في المناسبات` (neutral)                                   | US1 #3         |
| 4   | any                             | open Persons / Person Details                          | person badges still `عليك` / `عنده` / `خالص`, colors unchanged                           | SC-007         |
| 5   | 4+ transactions                 | open Home                                              | 3 newest rows in Transactions-tab order; tap row → details; "see all" → Transactions tab | US2            |
| 6   | transactions over 5 months      | open Home                                              | last 4 calendar months, oldest at start edge, empty month = zero bars                    | US3            |
| 7   | —                               | record / edit / delete a transaction elsewhere, return | all Home figures updated                                                                 | FR-012, SC-003 |
| 8   | airplane mode                   | open Home                                              | same figures as online                                                                   | FR-011         |
| 9   | —                               | tap header account icon                                | Account screen opens (sign-out / delete still work)                                      | FR-014         |
| 10  | —                               | tap `سجّل معاملة` / `ضيف شخص`                          | existing Add Transaction / Add Person open; back to Home changes nothing                 | FR-018         |
| 11  | note outbox count               | open Home, scroll, go back                             | outbox unchanged, no sync status change caused by Home                                   | FR-009, SC-004 |
| 12  | large account                   | cold-open Home tab                                     | real figures within 1 s                                                                  | SC-002         |
| 13  | switch to English, dark mode    | open Home                                              | all text localized, layout mirrors, readable in dark                                     | SC-005         |
