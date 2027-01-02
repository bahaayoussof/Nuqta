# Research: Export to a sheet (Excel)

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** These are the technical choices found in the code and the history, not new research. A rationale is given only where a commit, a pull request or a code comment states it. No item in the plan's Technical Context needed clarification.

## 1. File format: Excel, not CSV

- **Decision**: One `.xlsx` file with a tab for each kind of record (#89).
- **Rationale**: None is written down. The CSV version had one row per transaction, and a row for each person with none (`fb98b08`). The Excel file has separate tabs, real numbers and dates, and colours (`21b7140`).
- **Alternatives considered**: CSV. It was built on 2026-12-22 and replaced before any release.

## 2. Writing the file: the app's own writer

- **Decision**: `xlsxWriter.ts` writes the workbook's parts, and `fflate` zips them. It loads only when an export runs.
- **Rationale**: Plain JavaScript with no native code, and only what the export needs (code comment, `xlsxWriter.ts:4`). It loads late so that it never runs while the app opens (code comment, `sheetExportService.ts:137`). The writer and reader add about 33 KB (#89).
- **Alternatives considered**: None recorded.

## 3. Where to save: a folder from Android's picker

- **Decision**: The user picks a folder once, and the app remembers its address.
- **Rationale**: It needs no storage permission (`fb98b08`), and later exports take one tap (#89).
- **Alternatives considered**: None recorded.

## 4. The folder's name: a small native module

- **Decision**: `modules/folder-name` asks Android for the name. The address is used when Android gives none.
- **Rationale**: A folder picked from Downloads has only a number in its address, and `expo-file-system` reads names from the address (#193).
- **Alternatives considered**: "The folder you picked" in place of a number (#188). It was replaced on the same day.

## 5. Sharing: a copy in the cache

- **Decision**: `expo-sharing` sends a temporary copy, not the saved file.
- **Rationale**: The share module takes only the app's own files (code comment, `sheetExportService.ts:26`).
- **Alternatives considered**: None recorded.

## 6. Telling apart occasions that look the same

- **Decision**: Each transaction carries its occasion's date. Occasions that share a name and date also get a number.
- **Rationale**: The import can then tell which occasion a transaction belongs to (#149, `70f1358`).
- **Alternatives considered**: None recorded. People who share a name have nothing like this (spec, Finding 4).

## 7. Updates while a system screen is open

- **Decision**: The folder picker and the share sheet count as the app's own screens, so no update restarts the app under them.
- **Rationale**: A ready update restarted the app under the picker, and the first export was lost (#143).
- **Alternatives considered**: None recorded.

## 8. The form of a phone number

- **Decision**: An Egyptian number on a phone set to Egypt is written the local way, and every other number with its country code (#212). The import reads a number written just as the export writes an Egyptian one as Egyptian, on any phone.
- **Rationale**: A number written the local way was lost on a phone set to another country (spec, Finding 7). On a phone set to Egypt the file looks as it did before (#212).
- **Alternatives considered**: None recorded.
