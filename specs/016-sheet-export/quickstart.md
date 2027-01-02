# Quickstart: checking the export

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test. What was tried on a phone is in [tasks.md](tasks.md).

## Automated tests

```sh
npx jest tests/unit/sheetExport tests/integration/settings/notebook-sheet.test.tsx
npx jest tests/unit/backup/eraseDevice.test.ts tests/unit/settings/privacyPolicy.test.ts
```

Expected: every test passes. They cover the file, the folder handling, reading the file back, and the states of the sheet. The second command covers "Delete account" and the privacy policy.

## On a phone

Needs a build with the app's native modules (`npm run android`). Expo Go can't run it. Use a notebook with two or more people, one of them with no transactions, and an occasion.

1. **First export**: Settings > "Export to a sheet", and pick a folder. Expected: three steps, then "Notebook saved" with the file's name and the folder.
2. **Second export**: tap the row again. Expected: no folder picker, and a second file ending in " (1)".
3. **Open the file**. Expected: the tabs and columns in [contracts/workbook.md](contracts/workbook.md), and the same totals as the app.
4. **Share**, then close Android's share sheet. Expected: no error.
5. **Change the folder**. Expected: a new file in the new folder, and the next export goes there.
6. **Other language**: switch the app's language and export. Expected: the file's words and name in that language, and Arabic tabs right to left.
7. **Round trip**: import the file on a phone with an empty notebook. Expected: the same people, transactions and occasions (SC-004).

## Before the next release

8. **A folder inside Downloads**: pick one. Expected: the sheet shows the folder's real name, not a number. This is not confirmed yet (spec, Open question 1).

## When a save fails

Fixed in #213 (spec, [Findings](spec.md#findings)). Not tried on a phone yet.

9. **The remembered folder is gone**: delete it, export, then close the folder picker. Expected: "The file wasn't saved", with the folder's name and "Pick another folder". The close button works.
10. **From that failed sheet**: tap "Pick another folder", then close the picker. Expected: the same failed sheet, and it can be closed.
11. **A full phone**: only the automated tests cover it.
