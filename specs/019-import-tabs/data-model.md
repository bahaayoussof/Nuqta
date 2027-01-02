# Data Model: Import every tab, and people with no amount

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

The notebook's tables don't change. Everything here lives in memory until "Add".

## Tab (`SheetTab`)

| Field                        | Meaning                                              |
| ---------------------------- | ---------------------------------------------------- |
| `id`                         | Its place in the file                                |
| `name`                       | As in Excel; empty for a CSV                         |
| `table`                      | Headers and rows, each row's line unique in the file |
| `kind`                       | `data`, `summary` or `unmatched`                     |
| `rows`                       | How many rows, without blank, title and total rows   |
| `paidMinor`, `receivedMinor` | `bigint`: the sums of the amounts that can be read   |

`data` starts ticked. The other two don't.

## Column list (`TabGroup`)

| Field     | Meaning                                                        |
| --------- | -------------------------------------------------------------- |
| `key`     | The folded headers; for a tab with no headers, the tab itself  |
| `tabs`    | The ticked tabs that have these headers                        |
| `columns` | One meaning per column, detected over the rows of all its tabs |

## Review row (`ImportItem`)

Three new fields:

| Field       | Meaning                                                                              |
| ----------- | ------------------------------------------------------------------------------------ |
| `settled`   | A person with no amount. `amountMinor` is `null`, and that isn't a problem to fix    |
| `person`    | For a row from the People tab of Nuqta's own file: the phone, relationship and notes |
| `sheetName` | The name as the file has it, so that a corrected name keeps the person's details     |

| From                        | When                     | To                              |
| --------------------------- | ------------------------ | ------------------------------- |
| No amount, ticked           | The user unticks it      | No amount, unticked: skipped    |
| No amount                   | An amount is entered     | An ordinary transaction row     |
| No amount                   | Only the name is changed | Judged again under the new name |
| No amount, already in Nuqta | Nothing can tick it      | Skipped                         |

## Review groups, in order

`fix`, `existing`, `new`, then `noAmount`.

## Totals of the sheet

Compared only when every ticked tab has a total row. Each side is the sum of the tabs' totals, and it is compared with the ticked rows and the ones already recorded. A tab's own total is its last total row, or all its subtotals together when the last one covers only its own rows. A blank cell in any of them means that side isn't compared.
