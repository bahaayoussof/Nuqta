# Data Model: Import from a sheet (CSV and Excel)

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Everything here lives in memory until "Add". The notebook's tables don't change. `SheetTab`, `TabGroup`, and the `settled` and `person` fields of a row are in [spec 019's data model](../019-import-tabs/data-model.md).

## Column (`ImportColumn`)

| Field        | Meaning                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------- |
| `index`      | Its place in the file. It stays when the user reorders the list                               |
| `header`     | As in the sheet; for a sheet with no headers, the first row's value                           |
| `type`       | Text, number or date, from its values. Only shown                                             |
| `target`     | Name, paid, received, notes, date, ignore or custom. The first five belong to one column each |
| `customName` | The typed name when `target` is custom                                                        |

## Review row (`ImportItem`)

| Field                         | Meaning                                                       |
| ----------------------------- | ------------------------------------------------------------- |
| `line`                        | The sheet's row; an occasion is found by it                   |
| `name`, `direction`, `note`   | What will be saved                                            |
| `sheetName`                   | The name as the file has it, to find the person's details by  |
| `amountMinor`                 | Piasters, or `null` while it can't be read                    |
| `amountProblem`, `amountText` | Why it can't be read, and the cell as written                 |
| `date`                        | The sheet's, or today when the cell is blank or can't be read |
| `dateProblem`, `dateAssumed`  | The cell couldn't be read; the cell was blank                 |
| `included`                    | The user's own tick; `null` until they touch it               |

### Limits that send a row to "Need fixing", in the order checked

Name missing → name over 100 characters → amount negative or unreadable → date unreadable → note over 500 characters. Only the first is shown, and the next one after it is fixed. Of a person with no amount, only the name and the note are checked, and nothing when the notebook has them.

### Group and first tick

| Row                                           | Group            | Starts   |
| --------------------------------------------- | ---------------- | -------- |
| Has a problem                                 | Need fixing      | Blocked  |
| Name not in the notebook                      | New people       | Ticked   |
| Name in the notebook                          | Already in Nuqta | Ticked   |
| The same, and the transaction is recorded     | Already in Nuqta | Unticked |
| The same, and several people have the name    | Already in Nuqta | Blocked  |
| No amount, and the name isn't in the notebook | No amount        | Ticked   |
| No amount, and the name is in the notebook    | No amount        | Blocked  |

With "New person" chosen, rows four and five start ticked. Saving the edit sheet leaves `included` as it was. It clears `dateProblem` only when a date was picked.

## What is saved

| Record      | From                                                                                                                                                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Occasion    | Each picked one that isn't added into an existing one, when a transaction of it is added or the file has it with none: title, date, notes              |
| Person      | Each new name once: name, and from Nuqta's own file the phone, relationship and notes. A person with no amount and no such details gets the row's note |
| Transaction | Each ticked amount: person, occasion, direction, amount, date, note                                                                                    |

## Result row (`ImportResultRow`)

Name, amount and outcome: `added` (ticked), `skipped` (not ticked) or `failed` (still had a problem), which the user reads as "Needs fixing".
