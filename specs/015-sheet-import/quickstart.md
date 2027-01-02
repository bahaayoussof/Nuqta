# Quickstart: checking the import

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

## Automated tests

```sh
npx jest tests/unit/sheetImport tests/unit/sheetExport tests/integration/settings/sheet-import-screen.test.tsx
```

Expected: every test passes. Last run on 2027-01-02 at `0e0a9c3`: passed.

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
