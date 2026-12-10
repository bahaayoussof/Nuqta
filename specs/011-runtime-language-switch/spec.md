# Feature Specification: Runtime Language Switch

**Feature Branch**: `feature/011-runtime-language-switch`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Switching the app language at runtime. Settings already has a language row with three choices: System, العربية, English. Today it doesn't switch anything. Make it switch the whole app. System means follow the device language: Arabic if the device is Arabic, English otherwise. The choice applies immediately, everywhere, with no app restart and no reload: every screen, sheet, dialog, toast, empty state and error message. Direction follows the language. Arabic is RTL, English is LTR, and the layout mirrors with it, including the FAB side, the header, list alignment and any icon that implies direction. Numbers, dates and currency follow the chosen language's conventions, but digits stay Western (0-9), not Arabic-Indic. The choice is remembered across restarts, per device. It is not stored on the account. Nothing is left half-translated: a missing string in either language is a defect, not a silent fallback. Constraints: Don't change any screen's layout, copy or behaviour beyond what language switching requires."

## Context

This is the follow-up that 010 (Settings screen, "Language switch: follow-up, not 010") deferred. Today:

- The app language is fixed to Arabic when the app starts. Arabic and English text exist for every screen, but English is only reachable in temporary preview builds.
- The Language row (اللغة / Language) in Settings → التفضيلات / Preferences exists but **has no choices yet**: tapping it only shows the coming-soon toast (010 FR-005). The Appearance row directly above it is the model for this feature: a compact three-choice control (تلقائي / System, فاتح / Light, داكن / Dark) whose choice is remembered per device.
- Several things are decided once from the startup language and never change while the app runs: text direction, the font (Tajawal for Arabic, the phone's font for English), heading weights in shared components, and number, date and money formats.

This feature turns the Language row into a working two-choice control (العربية | English) and makes every one of those follow the live choice.

## Clarifications

### Session 2026-12-10

- Q: When no language choice is stored (fresh install or upgrade), what does the app show? → A: System (follow the phone). **Superseded** by the owner's change below: there is no System choice.
- Q: At the moment the owner switches language, what must stay exactly as it was? → A: Everything: Settings stays open at the same scroll position, and every tab keeps its search text, filters and scroll position (FR-003, FR-024).
- Q: Should the missing-text check only confirm both languages hold the same texts, or also that every text the screens ask for exists? → A: Both: same non-empty set in Arabic and English, and every text the screens ask for exists in both, including every possible value of names built at runtime (FR-021).
- Owner change (2026-12-10, during implementation): the Language row offers exactly two choices, العربية and English; the System choice is removed. The stored preference is Arabic or English only. On first launch with nothing stored, the app picks from the phone's language (Arabic → Arabic, English → English, anything else → Arabic) and stores it at once; from then on it is an explicit choice and the phone's language is never read again. A stored value of the removed System choice counts as nothing stored. The control stays the inline segmented control in the Settings row (FR-001, FR-004–FR-006, FR-019).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Switch the whole app to the other language (Priority: P1)

An owner opens Settings, picks English (or العربية) on the Language row, and the whole app changes at once: the Settings screen they are looking at, the tab bar, and every screen, sheet, dialog, toast, empty state and error message they open afterwards are in the chosen language, laid out in that language's direction, with no restart and no reload.

**Why this priority**: This is the feature. Without it the row does nothing and English is unreachable.

**Independent Test**: From an Arabic app, pick English on the Language row; without leaving or restarting, verify the Settings screen and tab bar are now English and left-to-right; then walk every screen and pop-up and verify the same. Pick العربية and verify the reverse.

**Acceptance Scenarios**:

1. **Given** the app shows Arabic, **When** the owner picks English on the Language row, **Then** within the same moment the Settings screen, its header and the tab bar are shown in English, left-to-right, and the Language row shows English as selected.
2. **Given** the owner just switched to English, **When** they open any tab, pushed screen (person, occasion, transaction details and forms, account, about, sync issues), bottom sheet (filters, date picker, selectors), dialog (sign-out, delete account, account deleted, other account's data) or trigger any toast, empty state or validation/error message, **Then** all of its text is English and its layout is left-to-right.
3. **Given** the app shows English, **When** the owner picks العربية, **Then** the same holds in Arabic, right-to-left.
4. **Given** the owner switched language, **When** they go back to a screen they visited before switching (e.g. a tab whose content was already loaded), **Then** that screen is shown in the new language and direction too, never in the old one.
5. **Given** the owner switched language, **When** they look at their own data (person names, occasion names, notes), **Then** that data is shown exactly as entered; only the app's own text changes.
6. **Given** the owner has scrolled down in Settings, **When** they pick a different language, **Then** Settings stays open at the same scroll position (no jump to the top, no navigation).
7. **Given** the Transactions tab has search text and a direction/person/occasion filter applied and is scrolled down, and the Persons tab has search text and is scrolled down, **When** the owner switches language in Settings and then opens those tabs, **Then** each tab shows the same search text, the same filters and the same scroll position as before the switch (filter chip labels now in the new language).

---

### User Story 2 - Layout and icons mirror with the language (Priority: P1)

When the language changes, everything that depends on reading direction mirrors with it: the floating add button moves to the other side, headers swap their back action and title alignment, lists and rows align to the new start edge, and every icon that points somewhere (back chevrons, row chevrons, forward arrows) flips. Icons that do not imply direction (close X, add +, search, the appearance and language icons) stay as they are.

**Why this priority**: A translated app in the wrong direction reads as broken; this is part of "the whole app switches".

**Independent Test**: Switch Arabic ↔ English and compare each screen against its mirror image: FAB side, header back action side, row chevrons, list alignment, text alignment in inputs, segmented controls' order, chart reading order.

**Acceptance Scenarios**:

1. **Given** Arabic (right-to-left), **When** the owner switches to English, **Then** the FAB moves from its Arabic side to the opposite side, the header's back action moves to the left, row chevrons point right, and list rows and section titles align to the left.
2. **Given** English, **When** the owner switches to Arabic, **Then** each of the above returns to its right-to-left placement.
3. **Given** either language, **When** a bottom sheet or dialog opens, **Then** it uses the same direction as the screen behind it.
4. **Given** either language, **When** a non-directional icon (close, add, search, sync, palette) is shown, **Then** it is not flipped.
5. **Given** the About screen's icon credit line, **When** shown in either language, **Then** it stays word for word and reads left-to-right (unchanged from 010 FR-014).

---

### User Story 3 - First launch picks the language from the device (Priority: P2)

An owner who has never chosen a language gets one picked for them on first launch: Arabic on an Arabic phone, English on an English phone, Arabic on any other phone. That pick is stored at once and behaves exactly like a choice they made.

**Why this priority**: Gives a sensible start without a System choice; lower than P1 because the two explicit choices already make the app usable in both languages.

**Independent Test**: With nothing stored, launch on an Arabic phone → Arabic; on an English phone → English; on a French phone → Arabic. In each case the Language row shows that language selected, and the choice is stored.

**Acceptance Scenarios**:

1. **Given** nothing is stored and the phone's language is any Arabic variant (e.g. Egyptian, Saudi), **When** the app starts, **Then** it is in Arabic, right-to-left, العربية is selected and Arabic is stored.
2. **Given** nothing is stored and the phone's language is any English variant, **When** the app starts, **Then** it is in English, left-to-right, English is selected and English is stored.
3. **Given** nothing is stored and the phone's language is neither Arabic nor English (e.g. French), **When** the app starts, **Then** it is in Arabic, right-to-left, and Arabic is stored.
4. **Given** a language is stored (picked by the owner or on first launch), **When** the phone's language changes, **Then** the app's language does not change, on return or on the next launch.
5. **Given** the phone stored the removed System choice (from a build before this change), **When** the app starts, **Then** it treats it as nothing stored (scenarios 1–3).

---

### User Story 4 - The choice survives restarts, per device (Priority: P2)

The owner's choice is remembered on this phone: closing and reopening the app, or signing out and signing in (with the same or another account), keeps the chosen language. A fresh install, or another phone, starts from the default.

**Why this priority**: Without it the owner re-picks the language every launch.

**Independent Test**: Pick English, force-close, reopen → English from the very first screen (no flash of Arabic). Sign out → sign-in screens are English. Sign in as another account → still English.

**Acceptance Scenarios**:

1. **Given** English was picked, **When** the app is reopened, **Then** the first screen drawn is already English and left-to-right, with no visible flash of the other language or direction.
2. **Given** English was picked, **When** the owner signs out, **Then** the welcome, sign-in, sign-up, forgot-password and reset-password screens are in English.
3. **Given** English was picked under account A, **When** account B signs in on the same phone, **Then** the app stays English.
4. **Given** English was picked on phone 1, **When** the same account signs in on phone 2, **Then** phone 2 shows its own choice (or the default), not phone 1's.

---

### User Story 5 - Numbers, dates and money follow the language, digits stay Western (Priority: P2)

Amounts, counts, dates, month names and the currency label follow the chosen language's conventions (Arabic month and weekday names and ج.م in Arabic; English names and EGP in English), and every digit the app shows is a Western digit (0–9) in both languages.

**Why this priority**: Part of a complete switch; formats are already language-aware per value, but are tied to the startup language.

**Independent Test**: In each language, check an amount with grouping and decimals, a calendar date, a month label on the Home chart, the date picker, and a count in a chip or indicator; confirm names/labels match the language and every digit is 0–9.

**Acceptance Scenarios**:

1. **Given** Arabic, **When** an amount of 1,234.50 is shown, **Then** it uses Western digits with the Arabic currency label ج.م; in English it uses Western digits with EGP.
2. **Given** either language, **When** a date, month or weekday is shown (lists, details, date picker, Home chart), **Then** names are in that language and the digits are 0–9.
3. **Given** either language, **When** any translated sentence includes a number (e.g. the largest-amount error), **Then** that number is in Western digits.
4. **Given** the owner switches language, **When** they look at an amount, date or count already on screen, **Then** it is re-shown in the new language's format.

---

### User Story 6 - Nothing half-translated (Priority: P3)

Every piece of app text exists in both languages. A missing string in either language is caught as a defect before release, not hidden by showing the other language or a raw key.

**Why this priority**: Guards the quality of US1; the check is a release gate rather than a user-facing flow.

**Independent Test**: Run the completeness check over both languages; it fails if any text key exists in one language but not the other, or is empty. Walk every screen in English and confirm no Arabic app text, raw key or placeholder appears (and vice versa).

**Acceptance Scenarios**:

1. **Given** a text key exists in Arabic but not English (or the reverse, or is empty), **When** the completeness check runs, **Then** it fails and names the key and language.2. **Given** the app is in English, **When** any screen, sheet, dialog, toast, empty state or error is shown, **Then** no Arabic app text and no raw key is visible (the owner's own data is exempt).
3. **Given** an error arrives from the sign-in service or sync that the app has no specific message for, **When** it is shown, **Then** the app shows its own generic message in the current language, never the service's raw text.
4. **Given** a screen asks for a text that exists in neither language (a fixed name, or one possible value of a name built at runtime), **When** the completeness check runs, **Then** it fails and names the missing key.

### Edge Cases

- **Switching while a toast is visible**: the language row's own interaction may leave the coming-soon or another toast on screen; any toast still showing re-renders in the new language or disappears as usual; it never stays in the old language.
- **State on other tabs**: pushed screens (forms, details) open above the tab bar, so none is open while Settings shows; what a switch could disturb is Settings and each tab's root screen. All of it is kept: search text exactly as typed, applied filters, and scroll positions; only labels and messages change language.
- **Validation errors already shown**: a form error already visible is re-shown in the new language.
- **Typed digits**: an amount typed with Arabic-Indic digits is still accepted (unchanged parsing); what the app *displays* is always Western digits.
- **Sorting**: lists sorted by name (persons) follow the chosen language's alphabetical order after a switch.
- **Mixed-direction text**: an English name inside the Arabic app (or an Arabic name inside the English app) still reads correctly and stays aligned to the screen's start edge.
- **Font**: Arabic uses the Arabic app font, English uses the phone's font; after a switch no text keeps the previous language's font, and heading weights match the language (as they do today for each language).
- **Rapid switching**: switching back and forth several times quickly ends in the last picked language, with no mixed state.
- **Stored choice unreadable** (e.g. storage error, unknown value, or the removed System value): the app treats it as nothing stored and picks from the phone's language (FR-006, FR-019) rather than failing to start.
- **Phone language changes while the app is closed**: once a language is stored the phone's language is ignored; the next launch uses the stored language.
- **Existing Arabic copy containing Arabic-Indic digits** (e.g. the largest-amount error "١٠ مليون"): corrected to Western digits; this is the only copy change this feature makes beyond the Language row itself.

## Requirements *(mandatory)*

### Functional Requirements

**The Language row**

- **FR-001**: The Language row in Settings → التفضيلات / Preferences MUST offer exactly two choices, العربية and English, in the same compact inline segmented control the Appearance row uses, replacing its coming-soon behaviour. There is no System / automatic choice. The labels "العربية" and "English" MUST be shown as written here in both app languages.
- **FR-002**: The control MUST always show the language actually applied to the app as selected.

**Applying the choice**

- **FR-003**: Picking a choice MUST apply it immediately across the whole running app, with no app restart, no reload and no confirmation step: every screen (including screens visited before the switch), the tab bar, headers, bottom sheets, dialogs, toasts, empty states, validation and error messages. The owner MUST stay on Settings at the same scroll position; nothing navigates.
- **FR-004**: The stored preference MUST be one of exactly two values, Arabic or English, and the app's language MUST be the stored one.
- **FR-005**: Once a language is stored, the phone's language MUST NOT be read again: a change of the phone's language never changes the app's language, on return to the app or on a later launch.
- **FR-006**: When no language is stored on this phone (fresh install, upgrade from a version before this feature, or a value treated as nothing stored per FR-019), the app MUST pick it once from the phone's preferred language — Arabic (any variant) → Arabic; English (any variant) → English; any other language → Arabic — apply it before the first screen is drawn, and store it immediately, so from then on it is an explicit choice (owner decision 2026-12-10). This means an owner whose phone is English sees English after upgrading.

**Direction and mirroring**

- **FR-007**: Arabic MUST lay out right-to-left and English left-to-right, everywhere, including bottom sheets and dialogs, which MUST match the screen behind them.
- **FR-008**: Layout MUST mirror with the direction: the FAB side, the header (back action side, title alignment), list and row alignment, section titles, text alignment in inputs, segmented controls' and chips' order, and the reading order of the Home chart.
- **FR-009**: Icons that imply direction (back/forward chevrons and arrows) MUST flip with the direction; icons that do not (close, add, search, sync, palette, language, account and other symbols) MUST NOT flip.
- **FR-010**: Direction MUST follow the app's resolved language, never the phone's own layout direction (e.g. an Arabic phone with English chosen is left-to-right).
- **FR-011**: Content that 010 fixed as left-to-right in both languages (the About screen's icon credit line and version) MUST stay as it is.

**Formats**

- **FR-012**: Amounts, counts, dates, month and weekday names, and the currency label MUST follow the resolved language (Arabic names and ج.م; English names and EGP), using the same date and number styles each language uses today.
- **FR-013**: Every digit the app displays — in formatted values and inside translated text — MUST be a Western digit (0–9) in both languages.
- **FR-014**: Values already on screen at the moment of a switch MUST be re-shown in the new language's format.
- **FR-015**: Name-sorted lists MUST use the resolved language's alphabetical order.
- **FR-016**: The font and heading weights MUST follow the resolved language (Arabic app font for Arabic, the phone's font for English), as each language has them today, and change with a switch.

**Remembering the choice**

- **FR-017**: The choice MUST be stored on this phone only and survive app restarts, sign-out and sign-in with any account. It MUST NOT be stored on, or synced with, the account.
- **FR-018**: On launch the stored choice MUST be applied before the first screen is drawn, so no screen ever flashes in the other language or direction.
- **FR-019**: A stored value that cannot be read or is not Arabic or English — including the removed System value stored by an earlier build — MUST be treated as "nothing stored" and resolved per FR-006 on that launch.

**Completeness**

- **FR-020**: Every user-facing app text MUST exist, non-empty, in both Arabic and English; the only exception is text that 010 fixed as verbatim (the icon credit line).
- **FR-021**: An automated check MUST fail the test run, naming the key and language, when (a) a text exists in one language but not the other, or is empty in either; or (b) a text the screens ask for does not exist in both languages, including every possible value of a text name built at runtime (e.g. one name per transaction direction). At runtime the app MUST NOT silently substitute the other language for a missing text.
- **FR-022**: Errors from the sign-in service or synchronization that the app has no specific message for MUST be shown with the app's own generic message in the current language, never the raw service text.

**Scope guard**

- **FR-023**: No screen's layout, copy or behaviour MAY change beyond what language switching requires. The only intended visible changes are: the Language row's control (FR-001), direction/mirroring and formats in English (FR-007–FR-016), and existing copy corrected to Western digits (FR-013).
- **FR-024**: A switch MUST keep all app state as it was: Settings' scroll position, and on every tab its search text (exactly as typed), applied filters and scroll position. Only the language, direction and formats of what is shown change.

### Key Entities

- **Language**: the owner's per-phone preference and the language the app shows. Arabic or English. Stored on the phone, not on the account; set from the phone's language on first launch (FR-006), then only by the owner. Determines text, direction, font and formats.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After picking a language, the visible screen is fully in the new language and direction in under 1 second, with no restart or reload, in 10 out of 10 tries on the reference phone.
- **SC-002**: In a walk-through of every screen, sheet, dialog, toast, empty state and error state in each language, 0 items show text in the other language, a raw key, or the wrong direction (owner data exempt).
- **SC-003**: The completeness check reports 0 missing or empty texts across both languages, and fails when one key is deliberately removed from either language, and when a screen is made to ask for a key that exists in neither.
- **SC-004**: 0 Arabic-Indic or Persian digits are displayed anywhere in the app in either language.
- **SC-005**: After a restart, 10 out of 10 launches show the stored language from the first screen with no visible flash of the other language or direction.
- **SC-006**: With nothing stored, the first launch shows Arabic on a phone set to Arabic, English on a phone set to English, and Arabic on a phone set to one other language, and stores that language; after that, a phone-language change leaves the app's language as stored.
- **SC-007**: After a switch, 100% of tab state checked (search text, filters, scroll position on every tab, and Settings' scroll position) is the same as before it.
- **SC-008**: Every screen passes a light- and dark-mode check in English on the phone (the full English pass 010 deferred), with no layout regressions in Arabic compared to before this feature.

## Assumptions

- **Default** (owner decision 2026-12-10, replacing the earlier System default): with nothing stored, or an unreadable stored value, the first launch picks Arabic, English or (for any other phone language) Arabic from the phone and stores it. Existing owners on an English phone see English after upgrading; that is accepted.
- **Control shape**: the two choices use the same compact inline segmented control as the Appearance row (010), so no new component and no new screen is introduced (Constitution V).
- **Language detection**: "the device is Arabic / English" means the phone's first preferred language is Arabic / English in any regional variant.
- **Formats**: each language keeps the date and number styles it has today (English dates day–month–year; Arabic with Western digits); this feature makes them follow the live choice, it does not redesign them.
- **Currency**: the app stays single-currency (EGP); only the label changes with the language (ج.م / EGP), as the existing texts already define.
- **Signed-out screens**: the choice can only be changed in Settings (signed in); signed-out screens follow the stored language (picked on first launch if the owner never chose). No language control is added to the auth screens.
- **State kept** (owner decision 2026-12-10): changing language never navigates away and never resets a screen; see FR-024.
- **Copy correction**: existing Arabic texts that contain Arabic-Indic digits are corrected to Western digits; the wording is not otherwise changed.
- **Dependencies**: builds on 010's Settings screen and Appearance-row pattern, the existing Arabic and English text sets, and the existing per-phone preference storage used for Appearance.
- **Out of scope**: languages other than Arabic and English, storing the choice on the account, per-account language, in-app translation of the owner's own data, and changing any wording beyond FR-013's digit correction.
