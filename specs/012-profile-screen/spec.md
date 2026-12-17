# Feature Specification: Profile and Account Screen

**Feature Branch**: `feature/012-profile-screen`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Feature 012: Profile and account screen. Replaces the current profile screen, fixes four known defects (dotted circle around the avatar, email left-aligned inside an RTL row, «Google حساب» word order, actions hanging at the bottom with a big empty gap). New layout: header, wordmark-watermark hero with avatar, centred name and email, one card of stacked label/value rows (name, email, password with change chip, sign-in method), sign out and delete account at the bottom. Name editable for everyone; email editable only for email/password accounts with a confirmation-link caveat; password change screen; Arabic/English, RTL/LTR, dark/light." Avatar upload was part of the original request and was removed by the owner on 2026-12-10 (see Clarifications).

## Context

Today the Account / Profile screen (reached from the Settings row «الحساب والملف الشخصي» and the Home header) is view-only: display name and email as plain label/value lines, a single-device note, the "saved data from another account" entry when it applies, then sign out and delete account pinned to the bottom of the screen. 001-authentication FR-022/FR-023 and DESIGN.md §36 made identity view-only and deferred display-name editing to Settings; 010-settings-screen left it deferred.

This feature **supersedes** those rules for this screen: 001 FR-023's "no display-name/email editing" clause and DESIGN.md §36 "identity fields are view-only" no longer apply. 001 FR-023's ban on language, theme and currency editing on this screen stays, and so does DESIGN.md §36 "actions stay at the bottom" (FR-007). The avatar is a static placeholder; this feature uses no file storage.

## Clarifications

### Session 2026-12-10

- Q: When an email/password user changes their email, who must confirm? → A: Both addresses. The provider's "secure email change" stays on: links go to the current and the new address, and the change completes only when both are opened. The screen copy says so (FR-015, FR-016).
- Q: What does the password row do for Google-only accounts? → A: It stays, locked, without the تغيير chip, with a short reason that the account signs in with Google and has no password (FR-021).
- Scope change (owner): profile photo upload is removed entirely — camera badge, picker, resizing, avatars bucket, storage access rules, photo path on the profile record, and photo cleanup on account deletion. User Story 5 and FR-022–FR-027 are deleted. The avatar is a static placeholder (FR-003); a real avatar is a later feature (FR-003a).
- Owner: sign out and delete account are pinned to the bottom of the screen (FR-007), replacing the earlier assumption that they follow directly after the content. The hero absorbs all spare height and the card sits directly above the actions.
- Design-reference rulings (owner): spec wins on the camera badge (none) and the gap above the actions (none); the references win on «إيميل وكلمة سر» (FR-006), «تسجيل الخروج» and «حذف الحساب نهائياً» as plain red text (FR-029a, labels only), and pencil icons on the name and editable email rows (FR-004, FR-014).
- Owner: neither old secondary item stays on this screen (FR-010 removed). The single-device note is dropped entirely (single-device is by design; the user cannot act on it). The "saved data from another account" entry is a sync concern and moves to Settings next to the sync section, inside 012 and in the same PR as the screen rewrite (revised by the owner later on 2026-12-10).
- Delivery (owner): two PRs. PR 1 = US1, US2, US3, US6 and the Settings move; in PR 1 the email row has no pencil for anyone, the email route does not exist, and Google accounts still show their locked reason. PR 2 = US4 (email change), which adds the pencil for email-only accounts and the route. **Superseded (owner, 2026-12-11)**: the split is dropped; US4 ships in the same PR.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See my account on a screen that looks right (Priority: P1)

A signed-in user opens Account and profile. They see the screen title with a back control, a hero area with the نُقْطة wordmark faintly behind a placeholder avatar, their name and email centred under it, one card listing name, email, password and sign-in method, and sign out and delete account pinned at the bottom. Nothing is misaligned, reversed or floating, in Arabic or English, light or dark.

**Why this priority**: This is the screen everyone sees and the owner's four defects live here. It is valuable on its own even before any editing works.

**Independent Test**: Open the screen with an email/password account and with a Google account, in each of Arabic-dark, Arabic-light, English-dark and English-light, on a short and a tall phone screen, and compare against the two design references and the four defect checks.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they open Account and profile, **Then** they see, top to bottom: header «الحساب والملف الشخصي» / "Account and profile" with a back control; the hero with the wordmark watermark behind the centred placeholder avatar; name and email centred under the avatar; one card with the rows الاسم, البريد الإلكتروني, كلمة السر, طريقة تسجيل الدخول; and, pinned at the bottom of the screen, sign out and delete account.
2. **Given** any user, **When** the screen shows, **Then** the avatar is a solid filled circle with the account icon, with no badge, no edit affordance, no dotted or dashed outline, and no dotted-circle glyph anywhere on the screen; tapping it does nothing.
3. **Given** the app is in Arabic, **When** the email shows in its card row, **Then** it is aligned to the right edge like the other values and its characters still read left to right (e.g. `name@example.com`, not `example.com@name`).
4. **Given** a Google account in Arabic, **When** the sign-in method row shows, **Then** it reads «حساب Google» (حساب on the right, Google on the left), never «Google حساب».
5. **Given** a short or a tall phone screen, **When** the screen shows, **Then** sign out and delete account sit pinned at the bottom edge above the system navigation area, the extra height goes to the hero so there is no empty block between the card and the actions, and when the content does not fit it scrolls above the actions, which stay visible.
6. **Given** the app is in English, **When** the screen shows, **Then** the same layout mirrors to left-to-right with English copy, and the back control points the correct way for the direction.
7. **Given** a user taps back, **When** they came from Settings or Home, **Then** they return there.

---

### User Story 2 - Change my name (Priority: P1)

Any signed-in user, whatever way they signed in, can change the name the app shows for them.

**Why this priority**: The only edit every user can make, and the long-deferred display-name editing.

**Independent Test**: Edit the name of a Google account and of an email/password account; the new name shows on this screen and everywhere else the name appears, and survives restarting the app.

**Acceptance Scenarios**:

1. **Given** a signed-in user (Google or email/password), **When** they tap the name row, edit the name and save, **Then** the new name shows in the card, under the avatar, and everywhere else the app shows their name, and it is still there after an app restart.
2. **Given** the user clears the name or enters only spaces, **When** they try to save, **Then** saving is blocked with a message that a name is required.
3. **Given** the user enters a name longer than the sign-up limit (100 characters), **When** they try to save, **Then** saving is blocked with the same too-long message as sign-up.
4. **Given** the user is offline, **When** they try to edit the name, **Then** they are told a connection is needed and nothing changes.
5. **Given** the save fails on the server, **When** the user saves, **Then** the old name stays, an error says the change was not saved, and they can retry.

---

### User Story 3 - Change my password (Priority: P2)

An email/password user taps تغيير on the password row, enters their current password and a new one, and the password changes.

**Why this priority**: Real account-security need, but used rarely; the screen is useful without it.

**Independent Test**: Change the password of an email/password account, sign out, sign in with the new password (works) and the old one (refused).

**Acceptance Scenarios**:

1. **Given** an email/password user, **When** they tap تغيير on the password row, **Then** a password-change screen opens asking for the current password, the new password, and the new password again.
2. **Given** the correct current password and a valid new password entered twice, **When** they submit, **Then** the password changes, the user stays signed in on this device, sees a success message, and returns to the profile screen.
3. **Given** a wrong current password, **When** they submit, **Then** nothing changes and an inline error says the current password is wrong.
4. **Given** a new password that does not meet the sign-in provider's minimum rules, or equals the current one, **When** they submit, **Then** nothing changes and an inline error says why.
5. **Given** the two new-password fields differ, **When** they try to submit, **Then** submission is blocked with the same mismatch message as sign-up.
6. **Given** the user is offline, **When** they submit, **Then** they are told a connection is needed and nothing changes.
7. **Given** a Google-only account, **When** the password row shows, **Then** it shows locked, without the تغيير chip, with a short reason that the account signs in with Google and has no password.

---

### User Story 4 - Change my email (email/password accounts only) (Priority: P2)

An email/password user changes their sign-in email. The change only takes effect after they confirm it from both their current and their new mailbox, and the screen tells them so plainly where they make the change. Google users see their email locked with a short reason.

**Why this priority**: Needed for people who change mailboxes; must be honest about the confirmation step or users will think it failed or that it already happened.

**Independent Test**: Request a change on an email/password account, check the screen states the caveat before and after submitting, open the link in the current mailbox only (nothing changes yet), then the one in the new mailbox, and verify sign-in works with the new address and the screen shows it; on a Google account verify the field is locked with its reason.

**Acceptance Scenarios**:

1. **Given** an email/password user, **When** they open email editing, **Then** next to the field, before submitting, the screen says plainly that the change is not instant: confirmation links will be sent to both the current and the new address, both must be opened, and the current email keeps working until then (exact wording per FR-016).
2. **Given** a valid new address, **When** they submit, **Then** the screen confirms links were sent to both addresses, the card still shows the current email as the sign-in email, and the row shows the pending new address with a note that it is waiting for confirmation.
3. **Given** a pending change, **When** the user has opened both links, **Then** the next time the profile loads it shows the new address as the email, the pending note is gone, and signing in works with the new address and no longer with the old one.
4. **Given** a pending change where only one of the two links was opened, **When** the user signs in or opens the screen, **Then** the current email still works and is shown as the sign-in email, and the change stays pending.
5. **Given** a pending change that is never confirmed, **When** the user signs in, **Then** the current email still works and the screen still shows it as the sign-in email.
6. **Given** an invalid address, the same address as now, or an address already used by another account, **When** they submit, **Then** nothing is sent and an inline error says why.
7. **Given** a Google account, **When** the email row shows, **Then** it is locked (no edit affordance) with a short inline reason that the email comes from the Google account and is changed there.
8. **Given** the user is offline, **When** they submit, **Then** they are told a connection is needed and nothing is sent.

---

### User Story 5 - Removed

Removed by the owner on 2026-12-10: profile photo upload is out of scope. The avatar is a static placeholder (FR-003).

---

### User Story 6 - Sign out and delete account, unchanged (Priority: P1)

Sign out and delete account work exactly as today, from their place pinned at the bottom of the screen.

**Why this priority**: Existing, safety-critical flows; the redesign must not break them.

**Independent Test**: Run sign out (with and without unsynced changes) and delete account (cancel, confirm, failure) from the new screen; outcomes match 001/004/007 behaviour.

**Acceptance Scenarios**:

1. **Given** the new screen, **When** the user taps sign out, **Then** the existing sign-out flow and its dialogs run unchanged.
2. **Given** the new screen, **When** the user taps delete account, **Then** the existing confirmation dialog opens; cancel changes nothing; confirm runs the existing deletion flow unchanged; a failure keeps everything and shows the existing failure message.
3. **Given** either flow is running, **When** the user looks at the screen, **Then** both actions are disabled until it ends, as today.

### Edge Cases

- **Account with both Google and email/password sign-in** (same verified email, linked per 001 FR-024): the sign-in method row lists both; email is locked with the Google reason (changing it would break the Google link); the password row behaves as for an email/password account.
- **Very long name or email**: wraps inside the card row (no truncation that hides the domain) and stays centred under the avatar; the layout does not break at the largest system font size, where the content scrolls above the pinned actions.
- **Name with diacritics or starting with a combining mark** (e.g. «نُقْطة»): shown correctly everywhere; no dotted-circle glyph appears anywhere on the screen.
- **Email change requested twice**: the newer request replaces the pending one; only the latest address is shown as pending.
- **Email change confirmed on another device or browser**: the change still takes effect; this screen shows the new address next time the profile loads.
- **Confirmation link expired**: the old address keeps working; the user can request again.
- **Offline**: the screen shows the last known name, email and sign-in method; every edit says a connection is needed; sign out and delete behave as today.
- **Session expired while editing**: the edit is not saved and the existing session-expired handling applies.
- **Language or appearance switched while the screen is open** (011): the screen re-lays out in the new direction/theme without losing an edit in progress.

## Requirements *(mandatory)*

### Functional Requirements

**Layout and defects**

- **FR-001**: The screen MUST replace the current Account / Profile screen at the same entry points (Settings row «الحساب والملف الشخصي», Home header) and MUST show, top to bottom: (1) header «الحساب والملف الشخصي» / "Account and profile" with a back control; (2) the hero; (3) name and email centred under the avatar; (4) one card of stacked rows; (5) sign out and delete account, pinned at the bottom (FR-007).
- **FR-002**: The hero MUST show the نُقْطة Thuluth wordmark as a faint watermark **behind** the avatar (not a heading above it), drawn from the app's single wordmark vector asset in the current text colour. Dark: wordmark white at 10% opacity over a radial gradient background. Light: wordmark near-black at 7% opacity over a white-to-#F7F8FB background. The placeholder avatar (FR-003) sits centred over the wordmark.
- **FR-003**: The avatar MUST be a static placeholder: a solid filled circle showing the app's existing account icon, with no badge, no edit affordance and no dotted or dashed outline; tapping it does nothing. The screen MUST NOT render a dotted-circle glyph (the mark shown when a combining character stands alone) anywhere. *(Defect 1.)*
- **FR-003a**: A real avatar, uploaded or chosen from a preset set, is a later feature, so the hero MUST give the placeholder the avatar's final size and position, letting a real avatar replace it without a layout change.
- **FR-004**: Each card row MUST show a small label above its value, with a hairline divider between rows and none after the last row. Rows, in order: الاسم / Name with a pencil (edit) icon at the row's end edge; البريد الإلكتروني / Email with a pencil icon at the end edge when editable (FR-014); كلمة السر / Password with a تغيير / Change chip at the end edge; طريقة تسجيل الدخول / Sign-in method (read-only, no icon). A locked row MUST show no pencil and no chip.
- **FR-005**: Email addresses MUST keep left-to-right character order in every language, and MUST be aligned like the surrounding text: centred in the hero; aligned to the start edge in card rows (right in Arabic, left in English). *(Defect 2.)*
- **FR-006**: The sign-in method value MUST read «حساب Google» / "Google account" for Google and «إيميل وكلمة سر» / "Email and password" for email/password (both, joined, when both are linked) (owner 2026-12-10, from the references). Mixed Arabic/Latin values MUST display in correct reading order, with the Arabic word first on the right. *(Defect 3.)*
- **FR-007**: Sign out and delete account MUST be pinned to the bottom of the screen, above the system navigation area, on every screen height (DESIGN.md §36 "actions stay at the bottom"). The hero MUST absorb all spare height with the avatar centred inside it, and the card MUST sit directly above the pinned actions, with no spare height between the card and the actions (owner 2026-12-10). When the content does not fit, it MUST scroll above the pinned actions, which stay visible. *(Defect 4.)*
- **FR-008**: The screen MUST match both design references (`design/profile-dark.jpg`, `design/profile-light.jpg`), which share one layout and differ only in colour tokens, in Arabic and English, RTL and LTR, dark and light. The references predate two owner decisions, and the spec wins on both: they show a camera badge on the avatar (removed, FR-003) and an empty block above the actions (removed, FR-007). All colours, type and spacing MUST come from the shared design tokens and the language-aware style pattern introduced in 011, so a language or appearance switch re-styles the screen in place.
- **FR-009**: All user-facing text on the screen and its edit flows MUST exist in Arabic and English with no hardcoded strings.
- **FR-010** (revised by the owner 2026-12-10): The profile screen MUST NOT show the single-device note (dropped from this screen; its other use on the sync-issues screen is outside 012) or the "saved data from another account" entry. That entry MUST move, unchanged in behaviour (004 FR-017e: only when inactive stores exist, same confirmations), to Settings next to the sync section, in the same release as the profile screen rewrite, so there is never a build without it.

**Name**

- **FR-011**: Users MUST be able to edit their display name regardless of sign-in method.
- **FR-012**: A name MUST be non-empty after trimming spaces and at most 100 characters (the sign-up rule), with the sign-up error messages.
- **FR-013**: A saved name MUST appear at once on this screen and everywhere else the app shows the user's name, and MUST persist across app restarts.

**Email**

- **FR-014**: Email MUST be editable only for accounts whose only sign-in method is email/password. For any account with Google sign-in it MUST be locked (no pencil icon, no other edit affordance) with a short inline reason that it comes from the Google account. The name row's pencil shows for every account (FR-011).
- **FR-015**: Submitting a new email MUST NOT change the sign-in email immediately. The system MUST send a confirmation link to both the current and the new address, and the change MUST complete only when both links have been opened (the provider's secure email change stays on; owner 2026-12-10). The current address MUST stay valid for sign-in until then; the new address becomes the sign-in email only after both confirmations.
- **FR-016**: Where the change is made (next to the email field, visible before submitting) the screen MUST state plainly, in both languages, that the change is not instant, that confirmation links go to both the current and the new address and both must be opened, and that the current email keeps working until then. After submitting, it MUST confirm both links were sent and show the pending new address on the email row as waiting for confirmation, while the confirmed address stays the shown sign-in email.
- **FR-017**: A new email MUST be well-formed (sign-up rule), different from the current one, and not used by another account; otherwise nothing is sent and an inline error says why. Sending limits imposed by the provider MUST surface as a "try again later" message.
- **FR-018**: After confirmation, the email shown on this screen and stored on the user's profile MUST be the new confirmed address the next time the profile loads.

**Password**

- **FR-019**: For accounts with email/password sign-in, the تغيير chip MUST open a password-change screen with three fields: current password, new password, new password again.
- **FR-020**: The change MUST succeed only when the current password is correct, the new password meets the provider's minimum rules (001 FR-018, no extra rules), differs from the current one, and both new entries match (001 FR-019). Each failure MUST show an inline reason and change nothing. On success the user MUST stay signed in on this device and see a success message.
- **FR-021**: For Google-only accounts the password row MUST stay in the card, locked: no تغيير chip and no way to open the password-change screen, with a short inline reason that the account signs in with Google and has no password (owner 2026-12-10). Setting a password on a Google-only account is out of scope.

**Removed**

- **FR-022 – FR-027**: Removed (owner 2026-12-10). Profile photo upload and its storage are out of scope; nothing in this feature uses file storage.

**General**

- **FR-028**: Every edit (name, email, password) MUST require a connection. Offline, the screen MUST show the last known identity and say a connection is needed when an edit is attempted, using the app's existing needs-connection message; nothing is queued for later.
- **FR-029**: Sign out and delete account MUST keep their current flows, dialogs, disabled-while-busy behaviour and failure messages unchanged (001 FR-010, FR-013–FR-017; 004; 007).
- **FR-029a**: On this screen only, the two actions MUST look as in the references (owner 2026-12-10): sign out is the existing secondary (outlined) button labelled «تسجيل الخروج» / "Sign out"; delete account is plain red text with no outline or fill, labelled «حذف الحساب نهائياً» / "Delete account permanently", still a full-size touch target. Only these two labels change; every dialog, confirmation and flow message keeps today's copy, and the Settings delete row is unchanged.
- **FR-030**: Every edit control MUST have an accessible label in the current language, locked rows MUST announce why they are locked, and the placeholder avatar MUST NOT be announced as a control.

### Key Entities

- **Profile**: the user's account record, already existing and unchanged in shape. Name and email are read from and written to it; email on it follows the confirmed sign-in address.
- **Pending email change**: the requested new address waiting for confirmation, held by the sign-in provider; shown on the email row until confirmed or replaced.
- **Sign-in methods**: the ways the account can sign in (Google, email/password, or both); drive what the sign-in method row shows and whether email and password are editable.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In all 4 combinations (Arabic/English × dark/light), on both an email/password and a Google account, the screen matches the design references in layout, order and colour tokens, as judged by the owner side by side.
- **SC-002**: All 4 defects are absent in all 4 combinations: no dotted/dashed circle or dotted-circle glyph; email reads left to right and sits on the start edge in card rows; «حساب Google» in correct order; on a short and a tall phone screen, sign out and delete account are pinned at the bottom edge with no empty block between the card and the actions.
- **SC-003**: A user changes their name in under 15 seconds from opening the screen, and the new name shows on every screen that displays it without restarting.
- **SC-004**: An email/password user changes their password in under 1 minute; afterwards sign-in works with the new password and fails with the old one in 100% of attempts.
- **SC-005**: 100% of email-change attempts show the not-instant caveat before submitting; until both links are opened the old address signs in; after both, only the new one does.
- **SC-006 – SC-008**: Removed with profile photo upload (owner 2026-12-10).
- **SC-009**: Every text on the screen and its flows exists in both languages (the 011 completeness check passes).

## Assumptions

- **Profile edits are online-only** and not part of offline-first sync (004 approves sync for its entities only; adding profile would need its own spec). The cached profile is still used for display offline.
- **Password change keeps the user signed in** on this device; whether other sessions end is the provider's default (the app is single-device per account).
- **Password-change screen asks for the new password twice**, for consistency with 001 FR-019, although the owner listed only current and new.
- **Name and email under the avatar** repeat the card values by design (references).
- Language, theme and currency stay off this screen (001 FR-023, 010).

### Dependencies / Blockers found while writing this spec

- **Settings change inside 012** (owner 2026-12-10): the "saved data from another account" entry moves to Settings next to the sync section in the same PR as the profile screen rewrite (FR-010). This amends 010's Settings layout.

- **Design files** (added 2026-12-10, copied from `specs/design/exports/account_profile_simplified/`): `design/profile-dark.jpg`, `design/profile-light.jpg`, `design/nuqta-wordmark.svg` (one path, fill and stroke `currentColor`, viewBox `38 38 294.72 177.17`).
- **The four defects are not in the current code**: today's screen has no avatar and no sign-in method row; the defects presumably come from an earlier mockup. The requirements still forbid them in the new screen.
- FR-015/FR-016 depend on the Supabase project's "Secure email change" auth setting being on (the hosted default); the plan verifies it on the DEV project before writing the copy.
