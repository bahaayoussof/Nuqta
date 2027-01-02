# Quickstart: checking the import of several tabs

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

## Automated tests

```sh
npx jest tests/unit/sheetImport tests/unit/sheetExport tests/integration/settings/sheet-import-screen.test.tsx
```

Expected: every test passes.

## On a phone

No new build is needed: the change is TypeScript only. The files are in `tests/fixtures/sheetImport/`, and every name in them is made up.

1. **Several tabs**: import `handmade-tabs.xlsx` and tap "Continue". Expected: "Choose tabs" with 2024 and 2025 ticked and the summary unticked; no cover.
2. **Select all**: untick 2024, then tap "Select all". Expected: both years ticked, the summary still unticked.
3. **Different headers**: continue. Expected: two lists of columns, named after their tabs, all matched; the total column on "Ignore".
4. **Review**: continue. Expected: the rows of both years together, no total row, and a button that says only "Add" with nothing above it.
5. **No amount**: import `handmade-no-amount.xlsx`. Expected: a last group, "No amount", ticked, with "Settled".
6. **Pen**: give one of them an amount. Expected: it moves to "New people".
7. **Add**, then open People. Expected: the others are there, settled, with no transactions.
8. **Again**: import the same file. Expected: those people can't be ticked, and say they are already in Nuqta.
9. **One tab**: import `handmade-total.xlsx`. Expected: no tab sheet.
10. **Filter**: in the review, show only the paid rows and tap "Add". Expected: all the rows show and nothing is saved. Tap again. Expected: they are added.
11. **Leaving**: edit a row, then go back to the first step and out. Expected: a sheet asks first.
