# Contract: the exported workbook

**Date**: 2027-01-02 | **Plan**: [../plan.md](../plan.md)

> **Retroactive.** This is the file as `src/features/sheetExport/notebookExport.ts` and `xlsxWriter.ts` write it at `16be84a`, with the form of phone numbers as #212 changed it. Nuqta's import, spreadsheet apps and the people who receive the file all depend on it.

**File name**: `دفتر النقطة 2026-12-25.xlsx` or `Nuqta notebook 2026-12-25.xlsx`, with the day of the export. Android adds " (1)" when the name is taken.

**Type**: `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`

## Tab 1: المعاملات / Transactions

One row per transaction, by person in name order, then oldest first.

| Arabic         | English         | Value                                                 |
| -------------- | --------------- | ----------------------------------------------------- |
| الاسم          | Name            | Text                                                  |
| التاريخ        | Date            | Date                                                  |
| استلمت         | Received        | Number, or empty                                      |
| دفعت           | Paid            | Number, or empty                                      |
| المناسبة       | Occasion        | Text                                                  |
| تاريخ المناسبة | Occasion date   | Date. Only when the notebook has occasions            |
| رقم المناسبة   | Occasion number | Number. Only when two occasions share a name and date |
| ملاحظات        | Notes           | Text                                                  |
| القرابة        | Relationship    | Text                                                  |
| الموبايل       | Phone           | Text                                                  |

## Tab 2: الأشخاص / People

One row per person in name order, then a totals row (الإجمالي / Total).

| Arabic           | English        | Value            |
| ---------------- | -------------- | ---------------- |
| الاسم            | Name           | Text             |
| القرابة          | Relationship   | Text             |
| الموبايل         | Phone          | Text             |
| عدد المعاملات    | Transactions   | Number           |
| إجمالي استلمت    | Total received | Number, or empty |
| إجمالي دفعت      | Total paid     | Number, or empty |
| ملاحظات عن الشخص | Person notes   | Text             |

## Tab 3: المناسبات / Occasions

Only when the notebook has occasions. One row each, newest date first, undated ones last, then the latest added first.

| Arabic              | English         | Value                                                 |
| ------------------- | --------------- | ----------------------------------------------------- |
| المناسبة            | Occasion        | Text                                                  |
| التاريخ             | Date            | Date, or empty                                        |
| عدد المعاملات       | Transactions    | Number                                                |
| إجمالي استلمت       | Total received  | Number, or empty                                      |
| إجمالي دفعت         | Total paid      | Number, or empty                                      |
| ملاحظات عن المناسبة | Occasion notes  | Text                                                  |
| رقم المناسبة        | Occasion number | Number. Only when two occasions share a name and date |

## Values

- **Amounts** are in pounds, exact to the piaster, as numbers. The file does not name the currency.
- **Dates** are spreadsheet dates, shown as `dd/mm/yyyy` in Arabic and `d mmm yyyy` in English.
- **Text** is stored as text, so `=1+1` is never a formula. Characters a workbook can't hold are removed.
- **Phones** are written the local way when they are Egyptian and the phone is set to Egypt, and in the international way otherwise. The import reads a local number written that way as Egyptian on any phone.
- **Look**: Arabic tabs open right to left. The header row stays in view and has filters. Received is green and paid is red.

## What the import relies on

- It knows the columns by their headers, in both languages, so a changed header must be matched in the import.
- It finds the People and Occasions tabs by their headers too, and takes the transactions from the first other tab. An older Nuqta does not know the Occasions tab, so that tab must stay after the first.
- It skips the totals row by its label.
- It uses the order of the rows and the People tab's counts: the transactions stand person by person, in that tab's order. That is how a name corrected in the transactions is known to be the same person.
