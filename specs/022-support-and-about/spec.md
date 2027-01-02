# Feature Specification: Help, About and the privacy policy screen

**Feature Branch**: `feature/022-support-and-about` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "The last retroactive spec, for help and About together: what a support message holds and where it goes, the photos picked for it, what happens with no internet or no mail app, the version and update lines, the links, the icon credits and the privacy policy screen. Say plainly what personal data leaves the phone with a support message."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `69b5e4c` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers are in [Clarifications](#clarifications), and what they change is in [Decided changes](#decided-changes). Bugs and gaps are in [Findings](#findings). The decided changes, but for DC-002, were done afterwards in #223, and the table, the stories and the requirements they touch now describe the app after it. Finding 8, which is about a document, was fixed with this spec.

## Context

Three small screens. **About** is opened from Settings. **Help and support** and the **privacy policy** are opened from About.

Help and support is a form that writes an email. The app doesn't send it: it opens the phone's mail app with the email ready, and the user sends it from there. There is no server and no ticket.

### What leaves the phone with a support message

Nothing leaves until the user presses Send in the mail app. Then the developer's own inbox receives:

| What                | Where it comes from                                                                                    | Can the user see and change it first?                |
| ------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Their email address | The mail app                                                                                           | They choose the account in the mail app              |
| Their name          | Filled in from the notebook, or from the linked Google account. It goes in the subject and in the text | Yes, in the form and in the mail. It can be empty    |
| The type            | "Complaint" or "Question"                                                                              | Yes                                                  |
| The message         | What they type                                                                                         | Yes                                                  |
| Up to 5 photos      | Only the ones they pick                                                                                | Yes, but not the details inside the file (Finding 2) |
| The app's version   | Added by the app, such as "App version: 1.2.0"                                                         | Yes, in the mail                                     |
| The quick update    | Added by the app: its number and the first 8 characters of its id, or "Update: none"                   | Yes, in the mail                                     |
| The Android version | Added by the app, such as "Phone: Android 15"                                                          | Yes, in the mail                                     |

**The app adds nothing else.** No person, occasion, amount or note from the notebook goes in, and no phone model or ID. A name or an amount does go if the user types it or if it shows in a photo they pick.

The screen that shows when the notebook doesn't open has its own "contact" button. Its email holds only what went wrong, the app's version and the Android version: no name and no photos.

**Out of scope**, and described elsewhere:

- The rest of Settings: [spec 010](../010-settings-screen/spec.md)
- Updates, and how the update number is made: [spec 017](../017-app-updates/spec.md)
- Crash reports, and what the policy says about them: [spec 018](../018-crash-reporting/spec.md)
- The app tour behind "App tour": [spec 021](../021-onboarding-tours/spec.md)

### Changes covered

| Change | Merged     | What it brought                                                                                 |
| ------ | ---------- | ----------------------------------------------------------------------------------------------- |
| #5     | 2026-12-10 | The first About: the name, four paragraphs, the icon credit and the version (spec 010)          |
| #39    | 2026-12-17 | The help form (`7d99cf8`), up to 5 photos (`a96a1e3`) and the policy inside the app (`0535423`) |
| #103   | 2026-12-24 | "Contact" on the screen of a notebook that doesn't open                                         |
| #105   | 2026-12-24 | About shows which update the app runs                                                           |
| #119   | 2026-12-26 | Today's About: the mark, two paragraphs, the three buttons and the credits in a sheet           |
| #121   | 2026-12-26 | The update number counts from the version, such as 1.1.0.1                                      |
| #127   | 2026-12-26 | "Delete account" deletes the copies of picked photos (`83632ca`)                                |
| #143   | 2026-12-26 | An update doesn't restart the app while the photo picker is open                                |
| #148   | 2026-12-28 | Help, the tour and the policy leave Settings. About is the only way to them                     |
| #182   | 2026-12-31 | About doesn't scroll when it fits                                                               |
| #223   | Not merged | Findings 1 and 3 to 7 (DC-001 and DC-003 to DC-007)                                             |

### Reasons found in the history

- **The mail app sends, not Nuqta**: no reason is stated. The code is kept apart so that an in-app sender can replace it later (`7d99cf8`).
- **The app and Android versions are added** so that a reply can match the build the user runs (`src/features/support/supportEmail.ts:15`).
- **The policy is inside the app** because the web page needed a connection (`0535423`).
- **The update number can be copied** so that a user can tell the developer exactly what is on their phone (`src/app/(app)/about.tsx:29`).

## Clarifications

### Session 2027-01-02

The owner approved this spec and answered its questions, the sixth later the same day. The app's code was changed afterwards, in #223.

- Q: Was the help form tried to the end on a phone? → A: No. The tests so far stopped when the mail app opened, and no message was sent. The tester gets three steps: one real message with a picture to the support address, one try with no internet, and one on a phone with no mail app.
- Q: What should the form do after the mail app closes? → A: On Android, always show the text the app already has, "If you sent the message from your mail app, we'll reply to your email", never "Your message was sent", and keep the message and the pictures.
- Q: Should the name still be filled in by itself? → A: Yes. The policy must name it, with the app's version and the Android version.
- Q: Should the hidden details be removed from photos? → A: Yes at first (all of them, the place included, keeping the right rotation). Replaced later the same day by the answer below.
- Q: When are the findings fixed? → A: Findings 1 to 7 later, in one small pull request for the app, made elsewhere. Finding 8 here. The policy page on the website is a separate change. (Finding 2 was dropped later the same day, below.)
- Q: Removing a photo's hidden details needs an image library that the app doesn't have, and a new APK. Should the app get one? → A: No. "مش عايز اي اضافات علي التطبيق": no addition of any kind to the app, and the photos go exactly as the user picked them ("يبعت الصور المرفوعه علي طول"). DC-002 is dropped, and Finding 2 stays.
- Q: Does the user see everything in the message before sending it? → A: Everything but the details hidden inside photo files. The policy must say so, and name the first 8 characters of the quick update's id beside its number (DC-003, #223).

### Decided changes

Done in #223, but for DC-002, which was dropped.

- **DC-001** (Finding 1): On Android, when the user comes back from the mail app, the form MUST show "If you sent the message from your mail app, we'll reply to your email" (`settings:support.opened`), and MUST NOT show "Your message was sent" (`settings:support.sent`). It MUST keep the message and the photos.
- **DC-002** (Finding 2): Dropped by the owner on 2027-01-02. A photo MUST go to the mail app exactly as the user picked it, and the app MUST NOT get a new library for it.
- **DC-003** (Finding 3): The name MUST stay filled in. The policy in the app MUST name everything a message carries: also the name, the app's version, the Android version, with DC-007 the update number and the first 8 characters of its id, and, since DC-002 is dropped, the details that a photo's file holds. It MUST say that the user can't see those details before sending.
- **DC-004** (Finding 4): With no mail app, the copy button MUST copy the whole message and the address.
- **DC-005** (Finding 5): Closing the form with something typed or picked MUST show the same "close without saving?" sheet as the other forms.
- **DC-006** (Finding 6): The app's copies of picked photos MUST be deleted once the form no longer needs them.
- **DC-007** (Finding 7): The email MUST show Android's own version, such as 15 and not 35, and the update number with the first 8 characters of its id.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Write to the developer (Priority: P1)

A user with a problem or a question writes it in the app and sends it from their mail app.

**Why this priority**: It is the only way to ask for help from inside the app.

**Independent Test**: In About tap "Contact", write a message, add a photo and tap "Continue in mail". The mail app opens with the address, the subject, the text and the photo.

**Acceptance Scenarios**:

1. **Given** the form opens, **Then** the type is "Question" and the name is filled in if the app knows one.
2. **Given** an empty message, **When** the user taps "Continue in mail", **Then** the form asks for the message and no mail opens.
3. **Given** a message, **When** the user taps "Continue in mail", **Then** the mail app opens with everything ready. With several mail apps, the phone asks which one.
4. **Given** the user comes back from the mail app, sent or not, **Then** the form says "If you sent the message from your mail app, we'll reply to your email." and keeps the message and the photos.
5. **Given** no app on the phone can open an email, **When** the user taps "Continue in mail", **Then** a sheet shows the address with "Copy the message", which copies the address, the subject and the whole message. The form keeps the text.
6. **Given** something was typed in the message or a photo was picked, **When** the user closes the form, **Then** the same sheet as in the other forms asks first.

---

### User Story 2 - Add photos (Priority: P2)

**Why this priority**: A picture explains some problems better, but the message works without it.

**Independent Test**: Add 5 photos, remove one and continue. The mail has 4.

**Acceptance Scenarios**:

1. **Given** fewer than 5 photos, **When** the user taps the add tile, **Then** the phone's own picker opens for the rest. The app asks for no permission.
2. **Given** 5 photos, **Then** the add tile is gone until one is removed.
3. **Given** the picker fails, **Then** the form says "We couldn't open your photos. Try again."
4. **Given** the mail app can't be opened with photos, **When** a plain mail link works instead, **Then** the form says that the picture has to be added in the mail.

---

### User Story 3 - See the version, the links and the credits (Priority: P2)

**Why this priority**: It is needed now and then, mostly when asking for help. The icons' licence needs the credit.

**Independent Test**: Open About and tap each button and link, then hold the two numbers.

**Acceptance Scenarios**:

1. **Given** About, **Then** it shows the mark, the name, "Your gift-money book", who made it, two paragraphs, and last the version and the update number.
2. **Given** About, **When** the user taps "Share Nuqta", **Then** the phone's share sheet opens with a short line and the download page.
3. **Given** About, **When** the user taps "Website", **Then** the browser opens the developer's site at its front page.
4. **Given** About, **When** the user taps "Icon credits", **Then** a sheet shows "Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified." and a link to the licence.
5. **Given** the two numbers, **When** the user holds them, **Then** both are copied, as spec 017 FR-022 says, and "Update number copied" shows.

---

### User Story 4 - Read the privacy policy (Priority: P2)

**Why this priority**: The app holds data about other people, so its rules must be easy to reach.

**Independent Test**: Turn the internet off and tap "Privacy policy" in About. The whole policy shows in the app's language.

**Acceptance Scenarios**:

1. **Given** no internet, **When** the policy opens, **Then** all of it shows, with its date.
2. **Given** a link in its text, **When** the user taps it, **Then** it opens in the browser or the mail app.
3. **Given** the end of the policy, **When** the user taps "Open the policy on the web", **Then** the published page opens. It is older than the text in the app ([spec 018](../018-crash-reporting/spec.md), Finding 1).

---

### Edge Cases

- **No internet, help**: nothing checks for a connection. The form and the mail app open as usual, and sending later is the mail app's job.
- **No internet, links**: the browser opens and shows its own error. About, the credits and the policy don't need a connection.
- **No browser, or nothing to share with**: the button does nothing. #119 states this as intended.
- **The user closes the form after coming back from the mail app**: the message is still there, so the sheet asks here too.
- **Only the name or the type was changed**: closing doesn't ask.
- **An update is ready while the user is in the mail app**: the app doesn't restart, because it restarts only from the five tabs.
- **"Delete account"**: any of the app's copies of picked photos still on the phone are deleted. An email that was sent stays in the two mailboxes.
- **The notebook doesn't open and there is no mail app**: that screen shows the address in its text, with no copy button.

## Requirements _(mandatory)_

### Functional Requirements

**Help and support**

- **FR-001**: The app MUST NOT send a support message itself. It MUST open it in the phone's mail app, addressed to the developer.
- **FR-002**: A message MUST hold only what the [table above](#what-leaves-the-phone-with-a-support-message) lists.
- **FR-003**: The name MUST come from the notebook, or else from the linked Google account. The user MUST be able to change or empty it.
- **FR-004**: The message MUST be required. The photos and the name MUST be optional.
- **FR-005**: A message MUST take at most 5 photos, each picked by the user in the phone's own picker.
- **FR-006**: If the mail app can't take the photos, a plain mail link MUST be tried, and the user MUST be told to add them.
- **FR-007**: If nothing can open an email, the address MUST be shown, with a way to copy it together with the whole message.
- **FR-008**: After the mail app, the form MUST NOT say that the message was sent, because Android can't tell. It MUST say that a reply comes if it was, and keep the message and the photos.
- **FR-009**: When the notebook doesn't open, the user MUST be able to write to the developer from that screen. The email MUST hold no name and no photos.
- **FR-017**: Closing the form with a message typed or a photo picked MUST ask first.
- **FR-018**: The app's copy of a photo MUST be deleted when the photo is removed from the form, and the rest when the form closes. They MUST stay on the way back from the mail app, which may still be reading them.

**About**

- **FR-010**: About MUST be reached from Settings, and MUST be the way to the help form, the tour and the policy.
- **FR-011**: About MUST offer sharing the app, the developer's site and contact.
- **FR-012**: About MUST show the version and the update number. Copying them is spec 017 FR-022.
- **FR-013**: The icon credit MUST be shown word for word, left to right in both languages, with a link to its licence.

**Privacy policy**

- **FR-014**: The policy MUST be readable in the app, in its language, with no connection, and MUST link to the published page.
- **FR-015**: The policy MUST name everything a support message carries, the first 8 characters of the quick update's id and the details inside a photo's file among them. It MUST say that everything but those details can be seen before sending.

**All three**

- **FR-016**: Every text MUST exist in Arabic and English.

### Key Entities

- **Support message**: a type, a name, a text, up to 5 photos, and the versions of the app, its quick update and Android. The app doesn't save it: it lives only while the form is open.

## Success Criteria _(mandatory)_

These outcomes were written from the finished feature. No targets were recorded when it was built.

- **SC-001**: From Settings, a user reaches the help form in 2 taps.
- **SC-002**: Everything in an email except its photos' inner details can be read by the user before it is sent.
- **SC-003**: A user is never told that a message was sent when it wasn't. (Finding 1 was a gap until #223.)
- **SC-004**: The whole policy can be read with no connection.

## Assumptions

- The user has a mail app with an account in it. Without one they can only copy the message and the address.
- The developer reads the inbox. The app can't tell whether a message arrived.

## Open questions

None. The owner answered all six on 2027-01-02 (see [Clarifications](#clarifications)). What nobody has tried yet is in the tester's steps, in [quickstart.md](quickstart.md).

## Findings

Found by reading the code. Findings 1 and 2 were confirmed in the Android source of the two libraries at the versions in use. None was tried on a phone. They are ordered by harm. Findings 1 and 3 to 7 are fixed in #223 (see [Decided changes](#decided-changes)). Finding 2 stays by the owner's choice: the policy names it instead. Finding 8 was fixed with this document. Each is described as it was, with the file and line numbers of `69b5e4c`.

1. **Fixed in #223. The app says "Your message was sent" even when it wasn't, and clears the form.** On Android the mail library answers "sent" as soon as the mail app or the list of mail apps closes, even if the user only went back (`MailComposerModule.kt`, `OnActivityResult`). The app believes it, shows the green message, and deletes the text and the photos (`src/app/(app)/support.tsx:122`). A user can wait for a reply to a message that never left. The comments and tests expect the opposite: that Android can't tell and keeps the text (`src/services/support/supportSender.ts:17`).
2. **A photo carries hidden details that the user isn't told about.** The photo picker makes a smaller copy and writes the original's details into it: the date, the camera's make and model, and the place if Android gives it (`ImagePickerUtils.kt`, `copyExifData`). Newer Android versions are expected to hide the place from an app that has no permission for it, and Nuqta asks for none. This was not checked on a phone.
3. **Fixed in #223. The policy doesn't name everything a support message carries.** It lists the email address, what was written and the photos. It leaves out the name that the app fills in, the app's version and the Android number (`src/features/settings/privacyPolicy.ts:342`). Its part on children also says that the app doesn't send the user's name.
4. **Fixed in #223. With no mail app, the message itself can't be copied.** The sheet copies only the address, so the user has to select the text by hand or write it again.
5. **Fixed in #223. Closing the form loses what was typed, with no question.** The forms for people, occasions and transactions ask first. This one doesn't.
6. **Fixed in #223. Copies of the picked photos stay on the phone.** They remain in the app's temporary files, even after a photo is removed from the form or the message is sent. Only "Delete account", an uninstall or Android itself clears them (`src/services/backup/eraseDevice.ts:48`).
7. **Fixed in #223. The two version lines say less than they seem to.** "Android 35" is Android's internal number: the user knows it as Android 15. The email from the screen of a notebook that doesn't open shows the same internal number. The update number isn't in the email, so the developer can't tell which quick update the phone runs, although About can copy it.
8. **Spec 010 was out of date about About.** It asked for four paragraphs, no links and no contact (FR-015), the credit on the page itself (FR-014) and the version as the last line (FR-010). #119 and #148 had changed all of these. **Fixed on 2027-01-02**: spec 010 and its screen contract now describe today's About and point here.
