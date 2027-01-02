# Feature Specification: Export to a sheet (Excel)

**Feature Branch**: `feature/016-sheet-export` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "Write the next retroactive spec: exporting to a sheet."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `16be84a` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers of 2027-01-02 are in [Clarifications](#clarifications), and what is still unconfirmed is in [Open questions](#open-questions). Bugs and gaps are in [Findings](#findings). Findings 1, 2, 3, 5, 6 and 8 were fixed afterwards in #213, and the requirements they touch now describe the fixed behaviour.

## Context

The export saves the whole notebook as one Excel file (`.xlsx`) in a folder the user picks. They can then read it, keep it, open it in Google Sheets or Excel, or send it to someone. Nuqta's own import can read the file back.

**In scope**: the "Export to a sheet" row in Settings, choosing and remembering the folder, what the file holds, the saving, saved and failed sheets, and sharing or opening the file.

**Out of scope**: how the import reads a file (spec 015, not on `master` yet), the Google Drive backup (spec 013), and the "save a copy" offered when the notebook does not open. That last one saves the notebook's own file, not a sheet.

### Pull requests covered

| PR         | Merged     | What it brought to this feature                                                                              |
| ---------- | ---------- | ------------------------------------------------------------------------------------------------------------ |
| #89        | 2026-12-26 | The export: the Excel file, the remembered folder, the saving, saved and failed sheets, share and open       |
| #143, #144 | 2026-12-26 | The app does not restart under the folder picker or the share sheet                                          |
| #149       | 2026-12-28 | The Occasions tab, and each transaction's occasion date and number                                           |
| #178       | 2026-12-30 | Settings checks whether there is anything to export without reading every record                             |
| #188       | 2026-12-31 | "The folder you picked" in place of a number, for folders picked from Android's Downloads (replaced by #193) |
| #190       | 2026-12-31 | The saving steps stay longer and fade into the result                                                        |
| #193       | 2026-12-31 | The folder's real name, asked from Android                                                                   |
| #201       | 2027-01-01 | No occasion type column                                                                                      |

The feature was released in 1.1.0 (#127) and 1.2.0 (#177). The 1.2.0 tag was made on 2027-01-01, so it includes #178 to #201. Pull requests that only changed shared styling (#185, #192) are left out.

An earlier version that saved a CSV file (`fb98b08`, 2026-12-22) was replaced inside #89 and never released.

### Reasons found in the history

- **A way out of the app.** Data could come in from a sheet, but could not leave to be read, kept or sent (#89).
- **Android's own folder picker.** It needs no storage permission (`fb98b08`).
- **A new file every time.** An earlier export is never replaced (code comment, `sheetExportService.ts:161`).
- **Totals but no net figure on the People tab.** This matches the person page (code comment, `notebookExport.ts:13`).
- **A date, and sometimes a number, beside each occasion.** They tell apart occasions with the same name (#149, `70f1358`).
- **The Occasions tab comes last.** An older Nuqta then still takes the transactions from the first tab (code comment, `notebookExport.ts:20`).
- **The steps stay on screen at least 0.7 seconds each.** They used to flash by. The save itself is not slowed (#190).
- **No restart under the folder picker.** A ready update restarted the app there, and the first export was lost (#143).
- **"Try again" in place of "Back" on the failed sheet.** "Back" did the same as the close button (`11e9046`).
- **Asking Android for the folder's name.** A folder picked from Downloads has only a number in its address (#193).

## Clarifications

### Session 2027-01-02

The owner reviewed this spec and answered its open questions. The first three answers are later changes. They are not in the app or the constitution today, and the requirements below do not include them.

- Q: Does the constitution allow the export? → A: Later change: amend Principle IV so that data may also leave the phone in a file the user exports or sends.
- Q: Should the "Delete account" sheet mention exported files? → A: Later change: keep the files where the user saved them, and add a line that says so.
- Q: Should the file name its currency? → A: Later change: yes, but not in the column headers, because the import recognises the columns by them.
- Q: Does a folder picked from Downloads show its real name in 1.2.0? → A: Not confirmed. The phone test of 1.2.0 exported to Documents only. The phone tester will check a folder inside Downloads before the next release (Open question 1).
- Q: Which findings will be fixed, and when? → A: Later, not here. Findings 1, 2 and 3 in one pull request, and findings 5 and 6 in another. For finding 5, only the policy inside the app changes then; its web page waits until before the app is published on Google Play. Finding 4 stays open, and will be decided together with the import's fixes. The other findings stay listed, with no fix planned.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Save the notebook as an Excel file (Priority: P1)

A user taps "Export to a sheet" in Settings, picks a folder the first time, and gets a file with everything in the notebook.

**Why this priority**: This is the reason the feature exists.

**Independent Test**: On a notebook with people, transactions and occasions, export for the first time. Check that the file is in the chosen folder and that its people, transactions and totals match the app.

**Acceptance Scenarios**:

1. **Given** no folder was picked before, **When** the user taps the row, **Then** Android's folder picker opens, and the file is saved in the folder they pick.
2. **Given** a folder was picked before, **When** the user taps the row, **Then** the file is saved there with no picker.
3. **Given** a file with today's name is already in the folder, **When** the user exports again, **Then** a second file is saved beside it and the first is unchanged.
4. **Given** an empty notebook, **When** the user opens Settings, **Then** the row says "Nothing to export yet" and can't be pressed.
5. **Given** no folder was picked before, **When** the user closes the folder picker, **Then** nothing is saved and Settings is as it was.

---

### User Story 2 - Read the file outside the app (Priority: P1)

The user, or someone they sent it to, opens the file in Google Sheets, Excel or LibreOffice and understands it with no explanation.

**Why this priority**: A file that is hard to read does not replace looking in the app.

**Independent Test**: Export in Arabic and in English and open both files. Check the direction, headers, dates, amounts and totals.

**Acceptance Scenarios**:

1. **Given** the app is in Arabic, **When** the file is opened, **Then** its tabs open right to left, with Arabic tab names and headers.
2. **Given** a transaction, **When** the user finds its row, **Then** its amount is under "Received" in green or "Paid" in red, as a real number that can be added up.
3. **Given** a person with no transactions, **When** the user opens the People tab, **Then** that person is there with a count of 0.
4. **Given** a note that starts with `=`, **When** the file is opened, **Then** the note shows as text and does not run as a formula.
5. **Given** a notebook with no occasions, **When** the file is opened, **Then** it has no Occasions tab.

---

### User Story 3 - Share or open the saved file (Priority: P2)

After saving, the user sends the file through another app, or opens it.

**Why this priority**: The file is already saved and can be reached from the phone's files app. This saves the trip.

**Independent Test**: Export, press "Share" and send the file to another app. Then press "Open the file".

**Acceptance Scenarios**:

1. **Given** the file was saved, **When** the saved sheet shows, **Then** it gives the file's name and folder, with "Share" and "Open the file".
2. **Given** the user presses "Share", **When** they close Android's share sheet without sending, **Then** no error shows.
3. **Given** no app on the phone opens Excel files, **When** the saved sheet shows, **Then** it says so and has no "Open the file" button.

---

### User Story 4 - Change the folder or recover from a failure (Priority: P2)

The user wants another folder, or the save failed and they need a way forward.

**Why this priority**: Folders get deleted and permissions get removed, but most exports never meet this.

**Independent Test**: Export, press "Change" and pick another folder. Then delete that folder and export again.

**Acceptance Scenarios**:

1. **Given** the saved sheet, **When** the user presses "Change" and picks a folder, **Then** a new file is saved there and that folder is remembered. The first file stays where it was.
2. **Given** the remembered folder is gone or no longer allowed, **When** the user exports, **Then** the folder picker opens again.
3. **Given** saving in a folder they just picked fails, **When** the failed sheet shows, **Then** it names the folder when its name is known, and offers "Pick another folder" and "Try again". "Try again" uses the same folder.
4. **Given** the notebook can't be read, **When** the failed sheet shows, **Then** it says nothing was saved and offers only "Try again".
5. **Given** the phone is full, **When** the user exports, **Then** the failed sheet says so, the folder stays remembered, and no unfinished file is left in it (#213).
6. **Given** the remembered folder is gone and the folder picker opened, **When** the user closes the picker, **Then** the failed sheet shows, offers only "Pick another folder", and can be closed (#213).

### Edge Cases

- **Closing the folder picker** after "Change" leaves the saved sheet as it was, and after "Pick another folder" it leaves the failed sheet as it was. When the picker opened because the remembered folder is gone, closing it shows the failed sheet (#213).
- **A full phone** is named on the failed sheet. The folder stays remembered, and no empty or unfinished file is left in it (#213).
- **Two people with the same name** have a row each on the People tab. On the Transactions tab only their relationship and phone can tell them apart (Finding 4).
- **Two occasions with the same name and date** are numbered on both tabs, oldest first. The number column is there only when this happens.
- **A deleted person whose transactions were kept** still appears by name, with no other details.
- **A phone number** is written the local way when it is Egyptian and the phone is set to Egypt, and in the international way otherwise.
- **A folder Android gives no name for** shows the last part of its address, which may be a number. Whether a folder picked from Downloads shows its real name is not confirmed on a phone (Open question 1). The top folder of the phone's storage shows as "The folder you picked".
- **Changing the app's language** changes the next file. Files already saved stay as they are.
- **With "remove animations" on**, nothing moves or fades. The steps still take their time.
- **A build without Android's share module** has no "Share" button.

## Requirements _(mandatory)_

### Functional Requirements

**Starting**

- **FR-001**: Users MUST be able to export from Settings, under "Your data".
- **FR-002**: The row MUST say "Nothing to export yet" and MUST NOT be pressable while the notebook has no people, transactions or occasions. This MUST be checked again each time Settings comes into view.
- **FR-003**: A second tap while an export is running MUST do nothing.
- **FR-004**: The export MUST work with no connection and no linked account.

**Folder and file name**

- **FR-005**: The first export MUST ask for a folder with Android's own picker. The app MUST remember a folder once a save in it works, and later exports MUST use it without asking.
- **FR-006**: When the remembered folder is gone, or the app may no longer write in it, the app MUST forget it and ask for a folder. After any other failure it MUST keep the folder and show the failed sheet (#213).
- **FR-007**: The file MUST be named "دفتر النقطة" or "Nuqta notebook", then the day's date (`2026-12-25`) and `.xlsx`. It MUST NOT replace an existing file.
- **FR-008**: The app MUST NOT restart itself for an update while the folder picker or Android's share sheet is open, or while the file is being made and saved (#211).

**What the file holds**

- **FR-009**: The file MUST hold every person, transaction and occasion that is not deleted, as they are at the moment of saving. The one exception is a deleted person whose transactions were kept: the file gives their name and no other details.
- **FR-010**: Tab names, headers, the date format and the file name MUST follow the app's language. What the user wrote MUST stay as written, apart from spaces at its ends.
- **FR-011**: The Transactions tab MUST have one row per transaction: name, date, received, paid, occasion, notes, relationship and phone. Rows MUST be grouped by person in name order, oldest first.
- **FR-012**: The People tab MUST have one row per person: name, relationship, phone, number of transactions, total received, total paid and notes. A totals row MUST come last. It MUST NOT give a net figure.
- **FR-013**: When the notebook has occasions, the file MUST have an Occasions tab after the other two. It MUST have one row per occasion, newest first and undated ones last: name, date, number of transactions, total received, total paid and notes.
- **FR-014**: When the notebook has occasions, each transaction MUST also give its occasion's date. Occasions that share a name and date MUST be numbered on both tabs.
- **FR-015**: Amounts MUST be exact numbers and dates MUST be real dates. Text MUST never run as a formula.
- **FR-016**: Each tab MUST have a header row that stays in view and has filter buttons. Received amounts MUST be green and paid amounts red. Arabic files MUST open right to left.
- **FR-017**: Nuqta's import MUST be able to read the file, in both languages, also after LibreOffice has saved it again. Phone numbers MUST stay the same when the file is read on a phone set to another country (#212).

**Saving, saved and failed**

- **FR-018**: While saving, a sheet MUST show three steps: gathering the transactions, making the file, and saving it in the folder. It MUST NOT be closable until the result shows, and a result MUST always come.
- **FR-019**: After saving, the sheet MUST show the file's name and folder, with "Share", "Open the file" and a small "Change" for the folder.
- **FR-020**: After a failure, the sheet MUST say that the file wasn't saved, name the folder when its name is known, and offer "Try again" in the same folder and "Pick another folder". If that folder is gone, "Try again" MUST open the folder picker. When the folder picker itself failed, or the remembered folder is gone and the user closed the picker, it MUST offer only "Pick another folder". When the phone is full, it MUST say so. A failed save MUST NOT leave a file behind, when the phone lets the app delete it (#213).
- **FR-021**: A screen reader MUST announce that it is saving, then the result, but not each step.

**Share, open and privacy**

- **FR-022**: Sharing MUST use a temporary copy of the saved file, which MUST be deleted when the sheet closes. Closing Android's share sheet MUST NOT count as an error.
- **FR-023**: "Open the file" MUST show only when an app on the phone can open it. Otherwise the sheet MUST say that no app can.
- **FR-024**: The file MUST be made on the phone. The app MUST NOT send it anywhere; only the user can, by choosing the folder or sharing it.
- **FR-025**: "Delete account" MUST forget the remembered folder and delete the share copy. Exported files stay where the user saved them.
- **FR-026**: The privacy policy inside the app MUST say that the notebook can leave the phone in a file the user exports or sends (#213).
- **FR-027**: An unexpected failure to read, pick a folder or save MUST be reported, with nothing from the notebook and no file or folder name. A full phone, a lost folder and a closed picker MUST NOT be reported (#213).

### Key Entities

- **Exported file**: One Excel file with the notebook as it was when saved. The app does not follow it afterwards.
- **Remembered folder**: The address of the last folder a save worked in, kept on the phone outside the notebook.
- **Share copy**: A temporary copy of the file in the app's cache, for Android's share sheet.

## Success Criteria _(mandatory)_

These outcomes were written from the finished feature. No targets were recorded when it was built. The gaps named in SC-005 were closed in #213.

### Measurable Outcomes

- **SC-001**: After the first export, saving a new file takes one tap.
- **SC-002**: The number of people, transactions and occasions in the file, and the totals received and paid, match the app exactly.
- **SC-003**: No export changes the notebook or an earlier exported file.
- **SC-004**: A file imported on an empty phone gives the same people, transactions, amounts, dates and occasions, when no two people share a name. (Finding 4 is the gap.)
- **SC-005**: After any export that does not finish, the user is told what happened, or is back in Settings as it was. (Findings 1 to 3 are the gaps.)

## Assumptions

- All amounts are in Egyptian pounds. The file does not name the currency (see Clarifications for the later change).
- The user wants the whole notebook. There is no choice of people, dates or occasions.
- The file is not protected. Anyone who can open it can read it.
- The file is for reading and moving records. The Drive backup remains the full copy: the file leaves out the notebook's name and the app's settings.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). One still needs a phone, and one a decision:

1. **Does a folder picked from Downloads show its real name?** Not confirmed on a phone. The phone tester will check it before the next release.
2. **What should happen to people who share a name when the file is imported?** See Finding 4. It will be decided with the import's fixes.

## Findings

Findings 1 to 4 were confirmed by running the app's own code with made-up data and a simulated folder and folder picker. The others were found by reading. None was tried on a phone. They are ordered by harm. What the owner decided about them is in [Clarifications](#clarifications). They are described as they were at `16be84a`, with the code lines of that commit.

**Fixed in #213**: findings 1, 2, 3, 6 and 8, and finding 5 inside the app. The policy's web page waits for the owner.

1. **The saving sheet can get stuck, and only closing the app gets out.** It happens when saving in the remembered folder fails and the user then closes the folder picker. The sheet keeps saying "Saving your notebook", and neither the close button nor Back works. The sheet opened before the failure, and a closed picker gives it no result (`src/features/sheetExport/NotebookSheet.tsx:162`, `:188`; `src/services/sheetExport/sheetExportService.ts:216`, `:226`). The notebook is not harmed.
2. **Closing the picker after a failure shows "Saving your notebook" with nothing being saved.** It happens after "Pick another folder" on the failed sheet. The sheet can be closed here, but the failure message and its buttons are gone (`NotebookSheet.tsx:158`, `:214`).
3. **A full phone is not explained.** Any failure in the remembered folder is taken to mean that the folder is gone. The folder is forgotten and the picker opens with no reason given (`sheetExportService.ts:216`). In a folder just picked, the message is only "Not saved in …". In both cases an empty file with the export's name can be left in the folder, because the file is made before it is filled (`:162`).
4. **People with the same name become one person after a round trip.** The import matches people by name, so all their transactions go to one person, and the second one's details are lost (`src/features/sheetImport/workbookTables.ts:145`). The file numbers occasions that look the same, but not people.
5. **The privacy policy leaves out the export.** It says the notebook's data leaves the phone "only through Nuqta's own Google Drive backup" (`src/features/settings/privacyPolicy.ts:221`, and `:48` in Arabic). `.claude/rules/security.md` asks for the policy to change together with what is sent. The policy also has a web page that must match.
6. **A shared copy can outlive "Delete account".** The copy is deleted when the sheet closes or at the next share. If the app is stopped while the sheet is open, the copy stays in the app's cache, and "Delete account" does not remove it (`src/services/backup/eraseDevice.ts:33`). Other apps can't reach the cache, and Android may clear it.
7. **A phone number could be lost between countries.** Fixed in #212, with the import's fixes; FR-017 and the edge cases describe the fixed behaviour. As it was: a number of the phone's own country was written without its country code (`src/features/sheetExport/notebookExport.ts:119`), and a phone set to another country found it invalid when importing and dropped it with no message (`src/services/sheetImport/sheetImportRepository.ts:21`).
8. **Failures are not reported.** A failed read or save never reaches `reportError`, so an unexpected fault in the export would not be seen.
9. **The row can be dead with no explanation.** If checking whether there is anything to export fails, the row can't be pressed and says nothing (`NotebookSheet.tsx:196`).
10. **Documents that don't mention the export.**
    - `specs/decisions.md` has no entry for `expo-sharing` or for the app's own folder-name module, though both are native code.
    - `specs/DESIGN.md` §35 has no export row, and lists the import under "Preferences".
    - `README.md` mentions only the import.
    - The comment at `NotebookSheet.tsx:47` still describes the "Back" button.
