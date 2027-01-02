# Data Model: Export to a sheet (Excel)

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** The export adds no table and no column to the notebook, and only reads from it. The layout of the file is in [contracts/workbook.md](contracts/workbook.md).

## Read from the notebook

Records that are deleted are not read. A person deleted in an old version, whose transactions were kept, gives those transactions their name only.

| Record      | Fields used                                                                        |
| ----------- | ---------------------------------------------------------------------------------- |
| Person      | id, name, phone, relationship, notes                                               |
| Transaction | id, person, occasion, direction, amount in piasters, date, note, time it was added |
| Occasion    | id, title, date, notes, time it was added                                          |

Totals and counts are worked out from the transactions while the file is made. Totals are `bigint`.

## Kept on the phone

| What              | Where                               | Set                         | Removed                                                     |
| ----------------- | ----------------------------------- | --------------------------- | ----------------------------------------------------------- |
| Remembered folder | AsyncStorage, `nuqta.exportFolder`  | When a save in it works     | When a save in it fails, or by "Delete account"             |
| Share copy        | `notebook-share` in the app's cache | When the user presses Share | When the sheet closes, or at the next share (see Finding 6) |

The exported file itself belongs to the user, in the folder they picked. The app keeps no record of it.

## Result of one export

| Result       | What it carries                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------ |
| Saved        | The file's name and address, the folder's name when known, its bytes for sharing, and two counts |
| Canceled     | Nothing: the user closed the folder picker                                                       |
| Read failed  | The cause                                                                                        |
| Write failed | The cause, and the folder's name and address when known                                          |

## What the sheet shows

| From          | When                                        | To                                                    |
| ------------- | ------------------------------------------- | ----------------------------------------------------- |
| Closed        | The first step starts                       | Saving                                                |
| Closed        | The folder picker itself fails              | Failed                                                |
| Saving        | The file is saved, and every step was shown | Saved                                                 |
| Saving        | Reading or saving fails                     | Failed                                                |
| Saved         | "Change", and a folder is picked            | Saving                                                |
| Saved         | "Change", and the picker is closed          | Saved, unchanged                                      |
| Failed        | "Try again", or another folder is picked    | Saving                                                |
| Saved, Failed | The user closes the sheet                   | Closed                                                |
| Saving        | The picker opens again and is closed        | Stays on Saving and can't be closed (Finding 1)       |
| Failed        | The picker is opened and closed             | Shows the saving title, and can be closed (Finding 2) |
