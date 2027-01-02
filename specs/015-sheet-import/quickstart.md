# Quickstart: checking the import

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

## Automated tests

```sh
npx jest tests/unit/sheetImport tests/unit/sheetExport tests/integration/settings/sheet-import-screen.test.tsx
```

Expected: every test passes. Last run on 2027-01-02 at `e02cbaf`: passed.

## On a phone

Not done yet for #212 and #215. No new APK is needed. The files are in `tests/fixtures/sheetImport/`, and every name in them is made up. Tabs and people with no amount have their own steps in [spec 019's quickstart](../019-import-tabs/quickstart.md).

1. **Ordinary sheet**: import `handmade-total.xlsx`. Expected: its columns are matched, no total row is in the review, and each date shows the month's name.
2. **Edit**: change a row's amount, go back to the columns and return. Expected: the change is still there.
3. **Add**: tap «إضافة». Expected: three counts that match the table, and the records in the app.
4. **Again**: import the same file. Expected: every row with an amount starts unticked and says why.
5. **No headers**: import `handmade-no-headers.xlsx`. Expected: every column starts on "Ignore", and the first row is in the review.
6. **Nuqta's own file**: export it, then import the file on a phone whose notebook is empty. Don't empty a real notebook for this. Expected: the same people, transactions and occasions.
7. **Corrected name**: import `nuqta-export-name-corrected.xlsx`. Expected: one person under the new name, with their details.
8. **Wrong file**: pick a photo renamed to `.csv`. Expected: a message, and another file can be picked.
9. **English and large font**: repeat steps 1 and 3 in English, then at Android's largest font. Expected: the layout mirrors, and no button or amount is cut off.

### After the findings were fixed

Steps 10 to 14 use one small sheet, made in Google Sheets with the headers الاسم، دفعت، استلمت، التاريخ. Give it a row dated 31/02/2026, a row whose amount is 100 formatted as US dollars, and two ordinary rows, one paid and one received. Save it as Excel.

10. **Unreadable date**: open that row and save it without touching the date. Expected: the date was empty, and the row is still under "Need fixing". Pick a date. Expected: it moves to its group, ticked.
11. **Another currency**: Expected: the row in dollars is under "Need fixing".
12. **Unticked row**: untick a row, then change its note. Expected: it stays unticked.
13. **Filter**: show only the paid rows and tap «إضافة» twice, quickly. Expected: every row shows again, and nothing is added until the next tap.
14. **Leaving**: edit a row, go back to the first step, then press Back, and then «اختار ملف تاني». Expected: both ask first, and "stay" keeps the edit.
15. **Subtotals**: import a sheet with two blocks of rows, each with its own total row. Expected: no line about the total above «إضافة».
16. **Nuqta's own file**: correct a person's name in the review and add. Expected: the new person has their phone and notes. Import the same file again. Expected: no empty occasion is made.

### The approved sentences

Steps 17 to 19 use Nuqta's own exported file, changed in Google Sheets and saved as Excel, on a phone that doesn't have its people and occasions.

17. **Occasion**: on the occasions tab, type a word in place of one occasion's date, and a text of more than 500 characters as its notes. Expected: both sentences show under its name when the occasions are chosen, and go when it is unticked.
18. **Person**: on the people tab, give a person with two transactions the phone 12, a relationship of more than 50 characters and notes of more than 500. Expected: three sentences on their first row in the review only. Untick that row. Expected: they move to the second.
19. **Result**: add a sheet with one row whose amount is a word. Expected: the row and its card read "Needs fixing", not "Failed".

The message for a notebook that can't be read has no step: a phone can't be made to show it. Its test covers it.
