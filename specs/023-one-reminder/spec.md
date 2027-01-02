# Feature Specification: One backup reminder on screen

**Feature Branch**: `feature/023-one-reminder`, from the head of PR #222 (`6072263`)

**Created**: 2027-01-02

**Status**: Draft, waiting for the owner. No code is written before approval.

**Input**: User description: "Never two backup reminders on screen, also with the app closed and offline, keeping the day count, the times and the cadence. It may use native code of our own, no new library. For the next APK only, not in the OTA."

## Context

The backup reminder (spec 020) comes at 20:00 while the notebook has changes that Google Drive doesn't have. Up to eight are booked ahead, so that they also come on a phone where Nuqta isn't opened.

Today each one stands beside the one before it until the app is opened or its daily check runs. On a phone that is offline or holds the check back, up to eight can gather: "7 days", "14 days", "21 days". Spec 020 records this as its known issue KI-001. A quick update can't fix it without the risk of a missed reminder, so the owner moved the fix to the next APK.

**In scope**: what happens on screen when a backup reminder comes, and phones that update from 1.2.0 or its quick updates with reminders already booked or on screen.

**Out of scope**: the times, how often they come, the words, the switch, the permission, what a tap opens, and the new-version notification. Spec 020 describes them, and none of them changes.

## Clarifications

### Session 2027-01-02

- Q: Can a reminder be missed so that two are never on screen? → A: No. The times, the cadence and the day count stay, also with the app closed and offline.
- Q: How does the fix reach users? → A: In the next APK only. The quick update on 1.2.0 (#222) keeps the known issue.
- Q: What may it use? → A: Native code of our own. No new library.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See one reminder, the latest (Priority: P1)

A user doesn't open Nuqta for weeks, and their changes aren't backed up. They see one reminder with the current number of days, not a pile.

**Why this priority**: It is the whole feature.

**Independent Test**: In a test build with the 7 days shortened to a minute, book the reminders, close the app and turn on airplane mode. After each minute there is one reminder, with a higher number of days.

**Acceptance Scenarios**:

1. **Given** a reminder on screen, the app closed and the phone offline, **When** the next one comes, **Then** it takes the place of the first, and there is one on screen with the new number of days.
2. **Given** the app isn't opened for two months (six with no account linked), **When** all eight have come, **Then** each came at its own time, and there was never more than one on screen.
3. **Given** the user swiped the reminder away, **When** the next one comes, **Then** it shows alone.
4. **Given** the app is open or in the background, **When** a reminder comes, **Then** it takes the place of the one on screen in the same way.
5. **Given** a reminder took the place of another, **When** the user taps it, **Then** the account and backup screen opens, once.
6. **Given** a "new version" notification on screen, **When** a reminder comes, **Then** both show: only reminders replace each other.

---

### User Story 2 - Update from 1.2.0 without a pile or a wrong reminder (Priority: P1)

A phone with 1.2.0, or one of its quick updates, has reminders booked and maybe several on screen. The user installs the new APK.

**Why this priority**: Every user comes from there, and a booking left behind could show a reminder on the wrong day.

**Independent Test**: With a build from before this feature, book reminders and let two come. Install the new build over it and don't open it. The next reminder leaves one on screen. Open it, back up, add a change, and no reminder comes at an old time.

**Acceptance Scenarios**:

1. **Given** reminders booked by the earlier version, **When** the new APK is installed and not opened, **Then** they still come at their times, and never two on screen.
2. **Given** several reminders left on screen by the earlier version, **When** the next one comes or the app is opened, **Then** one is left.
3. **Given** the new version was opened and booked its own reminders, **When** the time of an earlier booking passes, **Then** nothing comes because of it.

---

### User Story 3 - Take the one on screen away (Priority: P2)

Everything that removes a reminder today still does.

**Why this priority**: Spec 020 fixed this in #222, and the new way of showing must not undo it.

**Independent Test**: With one reminder on screen, back up. It goes. The same with the switch, and with "Delete account".

**Acceptance Scenarios**:

1. **Given** a reminder on screen, **When** a backup takes every change, the switch is turned off or the account is deleted, **Then** it goes, and no booked one comes.

### Edge Cases

- **Phone restart**: what is on screen goes, as Android always does. The booked ones come at their times, still one at a time. One due while the phone was off is lost, as today.
- **Two reminders that are late come together**, for example after the phone slept: one is left. Which of the two isn't promised.
- **Installed over the earlier version and not opened yet**: a reminder may make its sound twice, because the earlier version's booking and the new one can both go off. There is still one on screen. It ends when the app is opened.
- **Battery saving, or the app was force-stopped**: Android can hold reminders back until the app is opened, as today.
- **Notifications turned off in Android**: nothing shows, as today.
- **A quick update published after the next APK**: it reaches only phones with that APK or a later one with the same native side. Phones still on 1.2.0 keep what they have.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: There MUST never be two backup reminders on screen, whether the app is open, in the background or closed, and with or without a connection.
- **FR-002**: A reminder that comes MUST take the place of the one on screen, and show its own text and number of days. It MUST alert as a reminder does today.
- **FR-003**: This MUST NOT depend on the daily check, on a connection or on the app being opened.
- **FR-004**: The times, how often reminders come, the eight that come with the app closed, and the words MUST stay as spec 020 has them (its FR-008 to FR-011).
- **FR-005**: No reminder that comes today may be lost because of this change.
- **FR-006**: After an update from an earlier version, reminders it booked MUST still come until the app is opened, and MUST NOT come after the app has booked its own. Those it left on screen MUST be reduced to one when the next one comes or the app is opened.
- **FR-007**: Everything that removes a reminder from the screen or cancels the booked ones today MUST still do so (spec 020, FR-009 and FR-023).
- **FR-008**: The new-version notification MUST stay as it is.
- **FR-009**: Nothing new may be stored about the user, sent, or shown in a notification (spec 020, FR-019 and FR-020). No new permission may be asked for.
- **FR-010**: The change MUST reach users in a new APK only, never in a quick update to 1.2.0.

### Key Entities

- **Booked reminder**: one of up to 8, each with its own time and text. Android holds them. As today.
- **Reminder on screen**: at most one.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With the app closed and the phone in airplane mode, all 8 booked reminders come and there is exactly 1 on screen after each.
- **SC-002**: The days shown are 7, 14, 21, 28, 35, 42, 49 and 56 with an account linked, each at its own time.
- **SC-003**: After installing over the earlier version, without opening it, 0 reminders are lost and at most 1 is on screen from the next one on.
- **SC-004**: 0 reminders come at a time booked by the earlier version once the new one has been opened.
- **SC-005**: A phone on 1.2.0 is offered no quick update that holds this change.

## Assumptions

- PR #222 is merged first. This branch starts from its head and holds its commits.
- The branch is merged only when the next APK is being prepared. Once it is on `master`, a quick update from `master` no longer reaches phones on 1.2.0.
- "Alert as today" means that a reminder that replaces another can still make its sound: the phone's settings decide.
