# Feature Specification: Notifications

**Feature Branch**: `feature/020-notifications` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "Write a retroactive spec for notifications: what is sent and when, the permission request and a refusal, what a tap opens, both languages, what happens after a phone restart, sign-out and Delete account, and whether a notification can show a name or an amount on the lock screen."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `f9e98ab` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers are in [Clarifications](#clarifications), and two of them are [decided changes](#decided-changes-not-built-yet) that the app doesn't have yet. What isn't confirmed is in [Open questions](#open-questions). Bugs and gaps are in [Findings](#findings) and are not fixed here.

## Context

Nuqta keeps everything on the phone, so a lost phone with no backup is a lost notebook. New versions come from GitHub, not from a store that announces them. Since 1.2.0 the app can send two notifications, one for each:

- **Backup reminder**: every 7 days, while the notebook has changes that Google Drive doesn't have.
- **New version**: once for each new version, found by a check that Android runs about once a day.

The phone makes both by itself. There is no push service and no server.

One switch in Settings turns both on or off. It is off until the user turns it on. Android's own settings can turn off either kind alone.

**In scope**: both notifications, the sheet that asks, the switch, Android's permission, what a tap opens, the two languages, and what happens after a phone restart, a sign-out and "Delete account".

**Out of scope**: how updates download and install (spec 017), the backup itself (spec 013), the backup warning inside the app, and the progress notification that Android shows while it downloads an APK. Android makes that one. It names only "Nuqta" and the version, and the switch doesn't control it.

### Pull requests covered

| PR   | Merged     | What it brought                                                                          |
| ---- | ---------- | ---------------------------------------------------------------------------------------- |
| #131 | 2026-12-26 | Both notifications, the sheet that asks, the switch, and the daily check                 |
| #144 | 2026-12-26 | Android's permission prompt and settings no longer count as leaving the app              |
| #148 | 2026-12-28 | The Settings row shows only its name and the switch                                      |
| #156 | 2026-12-28 | The sheet that asks: a shorter title, two names, and two buttons side by side            |
| #157 | 2026-12-28 | The switch moves at the tap and doesn't flicker while it saves                           |
| #178 | 2026-12-30 | Notifications are set up after Home shows, so the app opens faster                       |
| #205 | 2027-01-01 | The decision record, ADR-032                                                             |

All of it reached users in 1.2.0 (2027-01-01). Versions 1.0.0, 1.0.1 and 1.1.0 send no notifications. They need native code, so a quick update can't bring them.

### What each notification says

| Notification                             | Title                                      | Text                                                                     | A tap opens        |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------ | ------------------ |
| Reminder, no Google account linked       | "Your notebook is only on this phone"      | "Link Google Drive to get everything back if the phone is lost or wiped." | Account and backup |
| Reminder, the last backup failed         | "7 days of changes aren't backed up"       | "The last Drive backup didn't go through. Tap to see why."               | Account and backup |
| Reminder, changes waiting                | "7 days of changes aren't backed up"       | "Tap to back them up to Drive."                                          | Account and backup |
| New version                              | "Nuqta 1.2.1 is available"                 | "Tap to download it, about 25 MB. Your notebook stays as it is."         | Home               |

The days, version and size are examples. The Arabic texts say the same. When the size is unknown, it is left out.

### Reasons found in the history

- **Why they exist.** A new version was only seen on Home, and nothing reminded the user about changes with no backup (#131, ADR-032).
- **Every 7 days** is the owner's choice (`src/services/notifications/backupReminder.ts:2`).
- **The days count from the first change that Drive doesn't have**, not from the last backup, so a notebook that is backed up and unchanged never gets a reminder (`notifications.ts:138`).
- **A sheet comes before Android's prompt**, so that the prompt isn't spent on someone who says no to the sheet (`NotificationsAskSheet.tsx:19`).
- **Eight reminders are booked ahead**, to cover a phone where Nuqta isn't opened for a long time. After about two months they stop until the app is opened (`backupReminder.ts:13`).
- **They are set up after Home shows**, because 1.2.0 opened slowly (#178, `src/features/startup/afterHome.ts`).
- **No server and no push**: constitution, Principle IX, and ADR-032.

No reason was found for the time of day a reminder comes today, or for opening Android's settings right after a refusal.

## Clarifications

### Session 2027-01-02

The owner approved this spec and answered its four questions. The app's code has not changed.

- Q: Were the notifications seen on a real phone, and did a reminder survive a restart? → A: The backup reminder came on the owner's phone on 2026-12-28, in a debug build with the test setting of one minute. No test was found of a reminder after a restart, or of either notification on the released 1.2.0 (Open question 1).
- Q: At what time of day should a reminder come? → A: Always at 20:00, the phone's local time. A decided change.
- Q: Should someone who doesn't link Google Drive keep getting the reminder every week? → A: Every week for the first 3, then every month. A decided change. With a linked account it stays every 7 days.
- Q: When are the findings fixed? → A: All 7, and both changes, in one later pull request.

### Decided changes, not built yet

Everything else in this spec describes today's app. These two describe what the later pull request brings, and then they replace the requirements named here.

- **DC-001**: Every reminder MUST come at 20:00 local time. Today it comes at the time the app first noticed the change (FR-008).
- **DC-002**: While no Google account is linked, a reminder MUST come every week for the first 3, and every month after that. Today it comes every 7 days (FR-008). With a linked account it stays every 7 days.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Be reminded that the notebook isn't backed up (Priority: P1)

A user records gifts for weeks with no backup. A notification tells them, and a tap takes them to where they can fix it.

**Why this priority**: A lost phone with no backup loses the whole notebook.

**Independent Test**: With notifications on and no Google account, add a transaction and leave the app. In a test build with the 7 days shortened to minutes, the reminder comes, and a tap opens the account and backup screen.

**Acceptance Scenarios**:

1. **Given** notifications are on and there are changes that Drive doesn't have, **When** 7 days pass from the first of them, **Then** a reminder comes, and again every 7 days.
2. **Given** no Google account is linked, **When** the reminder comes, **Then** it says the notebook is only on this phone.
3. **Given** the last backup failed, or the link to Google was lost, **When** the reminder comes, **Then** it says the last backup didn't go through.
4. **Given** a backup took every change, **When** the user leaves the app, **Then** the booked reminders are cancelled and the count starts again with the next change.
5. **Given** an empty notebook that was never backed up, **When** time passes, **Then** no reminder comes.
6. **Given** the app isn't opened for two months, **When** the eighth reminder has come, **Then** no more come until the app is opened.

---

### User Story 2 - Choose whether to get them (Priority: P1)

After the first new transaction, a sheet asks once: "Turn on notifications?". The user can also use the switch in Settings at any time.

**Why this priority**: Nothing is sent without this choice.

**Independent Test**: On a fresh install on Android 13 or later, add a transaction. The sheet shows. "Not now" closes it, and Android's prompt doesn't show. The switch in Settings then shows Android's prompt.

**Acceptance Scenarios**:

1. **Given** the sheet was never answered and notifications are off, **When** a new transaction is saved, **Then** the sheet shows. Editing a transaction doesn't show it.
2. **Given** the sheet, **When** the user taps "Not now", goes back or taps outside, **Then** it closes, Android isn't asked, and the sheet never shows again.
3. **Given** the sheet or the switch, **When** the user turns notifications on, **Then** Android 13 and later asks for permission. Earlier versions don't ask.
4. **Given** the user allows it, **When** Android's prompt closes, **Then** the switch is on, the reminders are booked and the daily check starts.
5. **Given** the user refuses and Android can still ask again, **When** the prompt closes, **Then** the switch goes back to off, and a later tap asks again.
6. **Given** Android can't ask again, **When** the user turns the switch on, **Then** Android's settings for Nuqta open. If the user allows notifications there, they are on when the app is back. (Finding 3: this also happens right after the refusal itself.)
7. **Given** notifications are on, **When** the user turns the switch off, **Then** the booked reminders are cancelled and the daily check stops.

---

### User Story 3 - Hear about a new version while the app is closed (Priority: P2)

A user who doesn't open Nuqta often learns that a new version is out.

**Why this priority**: Home offers the same version when the app is opened.

**Independent Test**: With notifications on and a newer version published, leave the app closed for a day or more. One notification comes. Tap it, and Home offers the version.

**Acceptance Scenarios**:

1. **Given** notifications are on, **When** Android runs the daily check and finds a newer version, **Then** one notification names it and its size.
2. **Given** a version was already announced, or Home already offered it, **When** the check runs again, **Then** nothing is sent.
3. **Given** the check fails, **When** it ends, **Then** nothing is shown, and the next day's check tries again.
4. **Given** Nuqta Dev, a debug build or an install from Google Play, **When** a version comes out, **Then** no new-version notification is sent. Reminders still work there.

---

### User Story 4 - Read nothing private on the lock screen (Priority: P1)

Someone else sees the phone's lock screen. A notification from Nuqta tells them nothing about the people or the money in the notebook.

**Why this priority**: The people in the notebook never agreed to be in it (constitution, Principle IV).

**Independent Test**: Read the texts in both languages. The only things filled in are a number of days, a version and a size.

**Acceptance Scenarios**:

1. **Given** any notification, **When** it shows on the lock screen or anywhere else, **Then** it holds no name, phone number, amount, note, occasion or Google account.
2. **Given** the phone is set to hide notification contents, **When** the screen is locked, **Then** Android decides what shows. The app asks for nothing special.

---

### User Story 5 - Get them in the app's language (Priority: P2)

Notifications, and their names in Android's settings, are in Arabic or English, like the app.

**Why this priority**: The text is the whole feature for someone who doesn't open the app.

**Independent Test**: Switch the language, leave the app, and read the next reminder and the two names in Android's settings.

**Acceptance Scenarios**:

1. **Given** Arabic, **When** a reminder counts days, **Then** the word after the number is right: "7 أيام" but "14 يوم".
2. **Given** reminders are booked, **When** the language changes and the user leaves the app, **Then** they are booked again in the new language.
3. **Given** the app is closed, **When** the daily check sends a notification, **Then** it uses the app's saved language.

---

### Edge Cases

- **Phone restart**: booked reminders are put back after the restart. One that was due while the phone was off is lost, and the next comes 7 days later. The daily check also goes on.
- **App update**: booked reminders are put back after the new version installs.
- **Sign-out from Google**: the whole notebook counts as not backed up again, so the reminders start, or go on, with "Your notebook is only on this phone". The switch stays as it was.
- **"Delete account"**: the switch goes back to off, and the sheet can ask again after the next first transaction. The booked reminders stay (Finding 1).
- **Restore or merge**: after a restore nothing is waiting, so the reminders stop when the user leaves the app. After a merge they stop only once the result is on Drive.
- **Permission removed in Android's settings**: the app notices when it is next in front. The switch shows off, and the reminders and the check stop.
- **One kind turned off in Android's settings**: the other goes on. The switch in Nuqta still shows on.
- **The app is open when one comes**: it shows, without a sound.
- **The phone's clock was wrong**: a first change dated in the future counts as now.
- **Android 12 and later**: the app doesn't ask for exact alarms, so a reminder can come late.
- **Battery saving, or the app was force-stopped**: Android can hold notifications back until the app is opened.
- **A tap on "new version" with no connection**: Home opens, but may have nothing to offer until a check works.
- **The app opened by a tap**: Home loads first, then the tap's screen opens.

## Requirements *(mandatory)*

### Functional Requirements

**The choice**

- **FR-001**: Notifications MUST be off until the user turns them on.
- **FR-002**: The app MUST ask once, in its own sheet, after a new transaction is saved, if it never asked and notifications aren't on. Any answer counts.
- **FR-003**: The app MUST show Android's prompt only after the user turns notifications on, in the sheet or in Settings.
- **FR-004**: One switch MUST control both notifications. It MUST show on only when the user wants them and Android allows them.
- **FR-005**: When Android can't ask again, turning the switch on MUST open Android's settings for Nuqta, and allowing it there MUST be enough. (Finding 3.)
- **FR-006**: The app MUST read Android's permission again each time it comes back.
- **FR-007**: Each kind MUST have its own entry in Android's settings, in the app's language.

**The backup reminder**

- **FR-008**: While the notebook holds changes that Drive doesn't have, a reminder MUST come every 7 days, counted from when the app first noticed one. It looks when Home shows and each time the user leaves or returns.
- **FR-009**: With no such changes, or an empty notebook that was never backed up, no reminder MUST be booked.
- **FR-010**: Reminders MUST be booked 8 ahead, and booked again after Home shows, each time the user leaves or returns, and when the switch changes. On leaving, this waits for the automatic backup.
- **FR-011**: The text MUST match the state at the last booking: no account, a failed backup, or changes waiting.
- **FR-012**: Booking again MUST replace the booked reminders, never add to them. (Finding 2: reminders already shown stay.)

**The new version**

- **FR-013**: While notifications are on, the app MUST look for a new version about once a day, when Android allows it and there is a connection.
- **FR-014**: A version MUST be announced at most once. Home's offer counts.
- **FR-015**: There MUST be no such check in Nuqta Dev, a debug build or an install from Google Play. A debug build has a test setting that allows it.

**Taps**

- **FR-016**: A tap on a reminder MUST open the account and backup screen.
- **FR-017**: A tap on a new version MUST open Home and look for the version again at once.
- **FR-018**: A tap MUST work with the app closed, in the background or open. (Finding 6.)

**Privacy**

- **FR-019**: A notification MUST NOT hold anything from the notebook or the Google account. It can hold only a number of days, a version and a size.
- **FR-020**: Notifications MUST be made on the phone. The only request they cause is the one to GitHub for the list of versions.

**Restart, sign-out and "Delete account"**

- **FR-021**: Booked reminders and the daily check MUST survive a phone restart and an app update.
- **FR-022**: Signing out of Google MUST NOT change the switch.
- **FR-023**: "Delete account" MUST forget the choices, the last version announced and the date the days count from. (Finding 1: the booked reminders stay.)

**Language**

- **FR-024**: Texts MUST follow the app's language, with the right Arabic word after a number.

### Key Entities

- **Choices**: whether the user wants notifications, whether the sheet asked, the last version announced, and the date of the first change that Drive doesn't have. Kept on the phone, outside the notebook.
- **Booked reminder**: one of 8 places, with a time and a text. Android holds it.
- **Permission**: allowed, can still be asked, or blocked. Android holds it.

## Success Criteria *(mandatory)*

These outcomes were written from the finished feature. No targets were recorded when it was built.

### Measurable Outcomes

- **SC-001**: A user with notifications on and changes not backed up gets a reminder in the week after the first change, and one a week after that, for about two months. (Finding 4 is a gap: a failed read restarts the week.)
- **SC-002**: A user whose notebook is fully backed up gets no reminder after leaving the app. (Finding 2: one already shown stays.)
- **SC-003**: Nobody gets a notification without having turned them on. (Finding 1 is a gap: reminders come after "Delete account".)
- **SC-004**: No version is announced twice on one phone.
- **SC-005**: 0 notifications hold a name, a phone number, an amount or a note, in both languages.
- **SC-006**: A tap opens the right screen every time. (Finding 6: it can open a second copy.)

## Assumptions

- Android runs the daily check when it chooses. It can come hours late, and on some phones not until the app is opened (`updateCheckTask.ts:19`).
- Android keeps the daily check across a restart, as its documentation says for this kind of job.
- What shows on the lock screen depends on the phone's settings. The app doesn't set it.
- The notification library behaves as in the version in use. An upgrade can change the restart and permission behaviour.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). One remains:

1. **Does a reminder come after a phone restart, and do both notifications work on the released 1.2.0?** No test of either was found. They go into the tester's prompt, together with the fixes.

## Findings

Findings 1, 3 and 4 were confirmed on 2027-01-02 by running the app's own code with a simulated Android side. The others were found by reading the app's code and, for 2, 3 and 6, the library's. None was tried on a phone. They are ordered by harm, and none is fixed here. The owner decided to fix all of them in one later pull request.

1. **"Delete account" leaves the booked reminders.** It clears the choices, but never cancels what Android holds (`src/services/backup/eraseDevice.ts`). The app is then on the start screen, where the code that cancels reminders doesn't run. Until someone starts a new notebook, up to 8 weekly reminders can still come about the deleted one, such as "Your notebook is only on this phone". A tap opens the start screen, and can then jump to the backup screen once a new notebook starts. Uninstalling the app ends them.
2. **Notifications already shown are never removed.** A backup cancels the coming reminders but not the one on screen, so "7 days of changes aren't backed up" stays after everything is on Drive. The booked reminders also have different ids, so if the app isn't opened they pile up: 7 days, 14 days, 21 days, up to 8. Turning the switch off and "Delete account" don't remove them either. Nothing in the app removes a shown notification; only a tap, a swipe or a phone restart does.
3. **Refusing can throw the user into Android's settings.** When a refusal is final, usually the second one, the app opens Android's settings for Nuqta at once (`src/features/notifications/useNotifications.ts:67`). The user just said no. From the library's code, closing the prompt without an answer can do the same. The choice is also kept as "on", so allowing notifications later for any reason starts both kinds.
4. **A failed read restarts the 7 days.** If the app can't tell whether there are unsaved changes, it acts as if there were none: it cancels the reminders and forgets the first date (`src/services/notifications/notifications.ts:146`). The same happens when it asks while the notebook is closed, as in a restore. The next booking counts from zero, so a reminder can come up to 7 days late. A phone where this keeps happening gets none, and it is not reported.
5. **A reminder can come just after a backup.** Reminders are booked again only when the user leaves, returns or changes the switch, not when a backup, a restore or a new link ends. One that is due while the app is still open shows even though the changes are on Drive. #131 and ADR-032 say they are booked again after those actions.
6. **A tap puts a second copy of a screen on top.** With a form open, "new version" opens another Home above it, and the form waits underneath. With the backup screen open, a reminder opens it again. Nothing typed is lost, but Back goes through both. A tap made while the app is running is also remembered, and can open its screen again after "Delete account" and a new start.
7. **The reminders, the daily check and the taps have no automated tests.** Only the sheet and the switch do. Findings 1 to 5 had no test that would have caught them.
