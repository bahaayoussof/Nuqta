# Feature Specification: Settings Screen

**Feature Branch**: `feature/010-settings-screen`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Feature 010: the Settings screen. Design export `specs/design/exports/settings_simplified/`, DESIGN.md §35. Settle which rows ship (drop any the app cannot support; backup, restore and export must not appear as working rows; cloud backup is out of scope), whether the language switch ships in 010 or as a follow-up and what it would change, and where the CC BY 4.0 icon credit line goes. Out of scope: the nav-bar trial and any tab rename; Settings stays in the tab bar."

**Design source used**: `specs/design/exports/settings_simplified/` (`screen.png` + `code.html`) and `specs/DESIGN.md` §35 "Settings" (the repo has no root `DESIGN.md`; §35 is the Settings section, as stated). Where the export and §35 differ, the export wins (owner preference), except where this spec drops a row on purpose.

## Context: what exists today

- The Settings tab is the fifth canonical tab. It is dimmed, announced as "coming soon", and shows a "coming soon" toast when tapped. Its icon is Solar's settings gear (Broken; Bold when active, never shown yet).
- **Sync status indicator today**: it is a strip under the header of all four built tabs (Home, Persons, Transactions, Occasions), hidden when everything is synced. (The first brief said it already lived only in Settings; it did not.) **Owner decision 2026-12-09**: this feature moves it. It is removed from those four tabs and Settings becomes the only place it lives, as a row that is always shown, synced state included (FR-004a–FR-004e). The per-record pending / needs-review badges on rows and details are not part of the indicator and stay where they are.
- The Account / Profile screen exists (reached from the Home header's account button). It shows display name and email (view-only), sign out, and delete account with its confirmation dialog.
- Colour mode follows the phone's setting only. There is no in-app choice. The account profile on the server has a `theme` field (`system`/`light`/`dark`, default `system`) that the app reads but never applies.
- The app language is fixed to Arabic at startup. Arabic and English text both exist for every screen.
- The app has no privacy policy text, no support contact (email, link or form), and no About or credits screen.
- The app's version number is set in one place (the app configuration) and today reads 0.1.0.

## Decisions this spec settles

### Rows from the export

| Export section | Export row | Ships in 010? | Why |
|---|---|---|---|
| الحساب | الحساب والملف الشخصي | **Yes** | Opens the existing Account / Profile screen. |
| التفضيلات | المظهر (تلقائي / فاتح / داكن) | **Yes** | Every screen already supports light and dark; only the choice is missing. |
| التفضيلات | اللغة | **Row only** (owner 2026-12-09) | Not built (see "Language switch" below); shown, taps show the coming-soon toast (FR-005). |
| البيانات | النسخ الاحتياطي (toggle) | **Row only** (owner 2026-12-09) | No backup exists (constitution IX). The toggle is shown off and never changes state; tapping it shows the coming-soon toast (FR-005). |
| البيانات | استعادة البيانات | **Row only** (owner 2026-12-09) | No restore exists; shown, taps show the coming-soon toast (FR-005). |
| البيانات | تصدير البيانات | **Row only** (owner 2026-12-09) | No export exists in any spec; shown, taps show the coming-soon toast (FR-005). |
| الخصوصية | سياسة الخصوصية | **Row only** (owner 2026-12-09, replaces Q2) | No policy text exists; shown, taps show the coming-soon toast (FR-005). |
| الخصوصية | حذف الحساب | **Yes** (owner 2026-12-09, replaces Q1) | Red row (export styling); runs the same delete confirmation and flow as the Account screen (FR-012). The Account screen keeps its own button. |
| عن التطبيق | عن نُقْطَة | **Yes** | Opens the About screen, which carries the icon credit (FR-014), the contact button, the app tour and the privacy policy (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)). The export's "عن دفتر النقطة" wording follows the app name approved in 009: "عن نُقْطَة" (§35). |
| عن التطبيق | الإصدار | **Moved to About** (owner 2026-12-10) | The app version, e.g. "0.1.0", is at the end of the About screen, above the update number (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)); no Settings row. |
| عن التطبيق | الدعم والمساعدة | **Row only** (owner 2026-12-09, replaces Q2) | No support channel exists; shown, taps show the coming-soon toast (FR-005). |
| — (not in the export) | Sync status row | **Yes** (owner decision) | The sync status indicator moves here from the four tabs (FR-004a–FR-004e). |

Every export row is shown, in the export's order and grouping (owner 2026-12-09). Settings shows, top to bottom: the sync status row (when it has something to say), the الحساب والملف الشخصي row in its own group with no label, التفضيلات (المظهر, اللغة), البيانات (النسخ الاحتياطي, استعادة البيانات, تصدير البيانات), الخصوصية (سياسة الخصوصية, حذف الحساب), عن التطبيق (عن نُقْطَة, الدعم والمساعدة). A section label shows only over two or more rows; the version is at the end of About, not a row (owner 2026-12-10). Rows that are not built show the coming-soon toast "لسه هيتعمل" / "Coming soon".

### Language switch: follow-up, not 010

The language switch does **not** ship in 010. It becomes its own feature (proposed 011).

Why: switching language is not a single setting flip in this app. Today the language is decided once when the app starts, and several things are fixed from it at that moment: the text direction of every screen (right-to-left vs left-to-right), the font (Tajawal for Arabic, the phone's font for English), heading weights in shared components, and the number, date and money formats. Switching while the app runs would need either an app restart flow or reworking all of those to follow a live choice. English has also never had a full check on the phone across every screen (only temporary preview builds in 009). That is a feature of its own with its own tests, not a row added to Settings.

What the follow-up would change, for the record:

- A stored language choice (Arabic default) that survives app restarts and is read before the first screen draws.
- The whole app redrawn in the chosen language and direction: text, mirrored layout and directional icons, font, number/date/money formats, and the right-to-left handling of pop-up sheets and dialogs.
- A defined moment when the change takes effect (immediately, or after a confirmed restart), with no lost unsaved input.
- A full English pass on the phone in light and dark.
- The Language row in Settings (التفضيلات), showing the current language.

### Icon credit (CC BY 4.0)

The exact line from 009 FR-014, **"Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified."**, goes on the **About screen** (عن نُقْطَة), in a sheet that opens from "حقوق الأيقونات" / "Icon credits", in both languages (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)). It is shown word for word (it is a licence credit, so it is not translated), laid out left-to-right inside the Arabic screen so it reads correctly.

## Clarifications

### Session 2026-12-09

- Q1: Delete account row in Settings? → A: No row in Settings; the action stays on the Account screen (FR-012). **Superseded 2026-12-09 (owner):** a red delete-account row runs the Account screen's delete flow.
- Q2: Privacy policy and Support rows? → A: Neither row; the الخصوصية section is not shown (FR-013). **Superseded 2026-12-09 (owner):** all export rows are shown; the unbuilt ones (language, backup, restore, export, privacy policy, support) show a coming-soon toast (FR-005, FR-013).
- Owner change: the sync status indicator moves from the four tabs into Settings only, as an always-shown row (FR-004a–FR-004e).
- Owner change (2026-12-09, after implementation; replaces "always-shown" above and the permanent synced row): the row shows only when there is something to say — pending with count, syncing with percent and bar, and the problem states while they last. When a sync finishes, the synced state shows for about 2 seconds and then the row disappears. Opening Settings with everything already synced shows no row (FR-004b, FR-004c, SC-008).
- Q: Which wording for the synced row and for the heading above the icon credit on About? → A: Option B — synced row "كل تعديلاتك متزامنة" / "All changes synced"; heading "حقوق الأيقونات" / "Icon credits" (FR-004c, FR-014).
- Q: Store the appearance choice on this phone only, or on the account via the unused server `theme` field? → A: Option A — this phone only; the server `theme` field stays unused; a reinstall or new phone starts on Automatic (FR-009).
- Q: With no connection and nothing waiting to upload, what does the sync row say? → A: Option A — the synced text as it is; no offline-specific copy, no last-sync time (FR-004b, FR-004c).
- Q: What should the Version row show? → A: the app version only, in x.y.z form (e.g. "0.1.0"); read-only; 010 does not change the version and adds no rule for when to raise it, which stays the owner's call (FR-010). (The owner revised this answer during the same day and settled on version only.)
- Q: Where does the sync row sit, and does it get a section heading? → A: Option A — its own group directly under the header, first on the screen, no heading (FR-004a).

### Session 2026-12-10

- Owner decision: the automatic appearance option reads "System" in English (not "Automatic"); Arabic stays "تلقائي" (FR-007). The appearance row stays on one line at every phone font size, with the row label and the three option labels at design size; no label is shortened or shrunk to fit (FR-007, Edge Cases).
- Owner decision: row icons, all Solar Broken — Appearance `palette-2`, Backup `archive-up-minimalistic`, Export data `archive-down-minimalistic`. They get the same optical centring as the other row icons.
- Owner decision (headers): the Settings header drops the account button (the الحساب والملف الشخصي row is the way into the profile) and shows the settings gear as its screen icon (FR-002). No tab header shows a subtitle (Home, Persons, Transactions; copy deleted); the detail screens keep their data line (person relationship • phone, occasion type • date). On a root header, when title and action no longer fit (large font) the action moves to its own line at the end instead of cutting the title.
- Owner decision (later the same day, replaces the gear above): no header shows a decorative screen icon (Home, Persons, Transactions, Occasions, Settings); the title names the screen and the same glyph is in the bottom tab. The Home account button and the add buttons stay. Titles keep their start position next to the action (FR-002).
- Owner decision: a section label shows only over two or more rows; the one-row الحساب label is removed (FR-003). The Version row leaves Settings; the same x.y.z version (no build number) is the last line of About, under the icon credit (FR-010).
- Owner decision (headers and adds; replaces "the add buttons stay" above): no tab header has an add button; every tab header is the title only, centred vertically, and Home keeps its account button (FR-002a). Each add moves to a floating button (FAB) on its screen (FR-019). The tab bar stays five evenly spaced tabs with no centre plus.
- Owner decision (FAB icons): Solar Broken has no bill-plus, so the Transactions FAB icon is a modified Solar drawing: the Broken `bill-list` outline with the set's plus. Occasions uses Solar Broken `gift` as a plain glyph, the only FAB without a plus (owner 2026-12-10); the Home sheet's occasion row carries the same `gift` (the cake-plus drawing is removed). Persons uses the 009 `userAdd` icon (`user-plus-rounded`, owner 2026-12-10), Home the plain `add` plus.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Open Settings from the tab bar (Priority: P1)

The user taps the Settings tab and gets a real Settings screen instead of a "coming soon" toast. The screen has the root header (title "الإعدادات" only; no screen icon, no account button, Clarifications 2026-12-10), the sync status row directly under it, and grouped sections of rows.

**Why this priority**: Without the screen nothing else in this feature is reachable; it also removes the last "coming soon" tab.

**Independent Test**: Tap the Settings tab in Arabic and English builds, light and dark. The screen opens, the tab shows as selected with the bold gear, and the other tabs still work.

**Acceptance Scenarios**:

1. **Given** any tab is open, **When** the user taps Settings, **Then** the Settings screen opens, the Settings tab is selected (Bold gear, "selected" announced), and no "coming soon" toast appears.
2. **Given** Settings is open, **When** the user taps another tab, **Then** that tab opens as it does today.
3. **Given** Settings is open, **When** the user taps the Account row, **Then** the existing Account / Profile screen opens, and Back returns to Settings.
4. **Given** a sync state that has something to say (pending, syncing, just finished, or a problem state), **When** Settings is open, **Then** the sync status row shows directly under the header; with everything already synced there is no row (details in User Story 1b).
5. **Given** Settings is open, **When** the user taps the language, backup (toggle), restore, export, privacy policy or support row, **Then** the coming-soon toast "لسه هيتعمل" / "Coming soon" appears, nothing navigates and nothing changes state (the backup toggle stays off).
6. **Given** Settings is open, **When** the user taps the red delete-account row, **Then** the same delete confirmation as on the Account screen opens, and confirming runs the same deletion flow.

---

### User Story 1b - See where sync stands in Settings, and only there (Priority: P1)

The sync status indicator leaves Home, Persons, Transactions and Occasions. Settings is its only home. There it is a row in the same style as the rows around it, shown only when there is something to say: changes still to sync with their count, syncing with its percent and the thin progress bar, a short "all synced" confirmation for about 2 seconds after a sync finishes, or one of the problem states. With everything already synced, there is no row. Its texts and its tap actions are the ones the indicator has today.

**Why this priority**: The owner wants the four main tabs free of the strip and one predictable place to check sync; moving it is part of the screen's core content.

**Independent Test**: Make changes offline, open each of the four tabs (no strip), open Settings (pending row with count), go online (syncing row with percent and bar), wait (synced row for about 2 seconds, then no row); reopen Settings (no row); tap the row in each state and compare with today's behaviour.

**Acceptance Scenarios**:

1. **Given** any sync state, **When** the user opens Home, Persons, Transactions or Occasions, **Then** no sync status strip or row is shown there; their per-record pending / needs-review badges still show as today.
2. **Given** changes not yet uploaded, **When** Settings is open, **Then** the row shows today's pending icon and text with the count, using today's two-form count wording (Arabic: one form for 3–10, another otherwise; English: one form for 1, another otherwise).
3. **Given** a sync is running, **When** Settings is open, **Then** the row shows today's syncing icon and "syncing N%" text and the thin progress bar along its bottom edge, updating as it runs.
4. **Given** a sync finishes while Settings is open and nothing is left to upload, blocked or paused, **When** the run ends, **Then** the row shows the synced state (synced icon and text) for about 2 seconds and then disappears on its own.
4a. **Given** nothing is left to upload and nothing is blocked or paused, and no sync has just finished, **When** the user opens Settings, **Then** no sync row is shown.
5. **Given** blocked changes, a sign-in-required pause, a pending account-deletion check, or a deleted account, **When** Settings is open, **Then** the row shows today's icon and text for that state (warning colour for needs review), and tapping it does exactly what tapping the strip does today (Needs Attention screen, sign-in help dialog, deletion status check, keep/remove dialog).
6. **Given** a pending state, **When** the user taps the row, **Then** today's "changes upload only while the app is open" dialog opens; **Given** syncing or synced, **When** tapped, **Then** nothing happens and the row shows no chevron.
7. **Given** a screen reader is on and Settings is open, **When** the state changes, **Then** the change is announced as today.

---

### User Story 2 - Choose light, dark or automatic appearance (Priority: P1)

The user picks how the app looks: automatic (follow the phone), light, or dark. The choice applies at once to every screen, including the status bar, and is still in effect after the app is closed and reopened, offline or online.

**Why this priority**: It is the only real preference the design offers that the app can fully support today.

**Independent Test**: Pick each option with the phone set to light and then to dark, close and reopen the app, and check the screens and status bar.

**Acceptance Scenarios**:

1. **Given** a fresh install, **When** Settings opens, **Then** "تلقائي" (Automatic) is selected and the app follows the phone's mode, as today.
2. **Given** the phone is in light mode, **When** the user picks "داكن" (Dark), **Then** every screen, sheet, dialog and the status bar switch to dark at once, without leaving Settings.
3. **Given** the user picked Light or Dark, **When** the phone's mode changes, **Then** the app does not change.
4. **Given** the user picked Automatic, **When** the phone's mode changes, **Then** the app follows it.
5. **Given** the user picked a mode, **When** the app is closed and reopened (also with no connection), **Then** the same mode is selected and applied from the first screen.
6. **Given** a screen reader is on, **When** the user moves over the control, **Then** each option is announced with its name and whether it is selected.

---

### User Story 3 - See the app version and the About screen with the icon credit (Priority: P2)

The user opens "عن نُقْطَة" from Settings. It shows the app name and version, and leads to the icon credit line (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)).

**Why this priority**: The credit is a licence obligation deferred from 009; the version helps support and testing. Neither blocks daily use.

**Independent Test**: Open Settings, open About, read the version, tap "Icon credits", read the credit line, go back.

**Acceptance Scenarios**:

1. **Given** Settings is open, **When** the user opens About and looks at its end, **Then** "الإصدار" shows the app's configured version in x.y.z form, with the update number under it. A tap does nothing, and a long press copies both (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)).
2. **Given** Settings is open, **When** the user taps "عن نُقْطَة", **Then** the About screen opens with the app name, and a tap on "Icon credits" (حقوق الأيقونات) opens a sheet showing exactly "Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified."
3. **Given** the About screen is open, **When** the user taps Back, **Then** Settings shows again; the About screen has no tab bar.

---

### Edge Cases

- The appearance choice cannot be saved (storage error): the app keeps showing the mode the user picked for this session and keeps the last saved choice for the next start; it never crashes or blocks Settings.
- Signed out or session expired while on Settings: the existing app-wide rules apply (Settings adds no new sign-in or lock behaviour); the appearance choice belongs to the device, so it is not lost by sign-out or account switch.
- Offline: every 010 row works offline except حذف الحساب, which behaves exactly as on the Account screen (no connection → its existing needs-connection message). With changes waiting, the sync row shows the pending state with its count, as the strip did; with nothing waiting, there is no row (FR-004b).
- A sync problem appears while the user is on another tab (blocked change, sign-in required, deletion pending, account deleted): no strip warns there any more. The user sees it on the per-record badges (blocked / pending changes) and when opening Settings. Dialogs that already open by themselves today (the confirmed-deletion keep/remove dialog) keep doing so; they do not depend on the strip.
- Screen-reader announcements of sync state changes happen only while Settings is open, because the row is only there.
- A sync finishes or fails while Settings is open: the row changes state in place (syncing → synced for about 2 seconds and then gone, or → pending / needs review) without leaving the screen.
- Pending count 0 while the state is "pending" or "waiting" (today: strip hidden): counts as synced — no row, or the short synced confirmation if it was just reached from a shown state.
- An unbuilt row is tapped several times in a row: the toast stays up and its timer restarts from the last tap; nothing else happens.
- The backup toggle is tapped: it stays off (it may move under the finger and snap back) and the toast shows.
- The user leaves Settings during the 2-second confirmation: it ends on its own; coming back after it has ended shows no row.
- Large text sizes: row labels and the three-way control wrap or shrink without being cut off, and each touch target stays at least 44 × 44. Exception (owner, 2026-12-10): the appearance row keeps its label and option labels at design size and stays on one line at every font size.
- The phone changes mode while a dialog or sheet is open with Automatic selected: the open dialog follows like the screen behind it.
- English layout (when previewed): rows, chevrons and the control mirror correctly; the credit line reads left-to-right in both languages.

## Requirements *(mandatory)*

### Functional Requirements

**Screen and navigation**

- **FR-001**: The Settings tab MUST open the Settings screen. It MUST no longer be dimmed, announced as "coming soon", or show the "coming soon" toast. It MUST show the Bold settings gear when selected and the Broken one otherwise, like the other tabs. The tab's label, position and the five-tab order MUST NOT change, and the tab MUST NOT be renamed.
- **FR-002**: The Settings screen MUST use the root header used by the other tabs, with the title "الإعدادات" / "Settings" and no screen icon (owner 2026-12-10). It has no account button: the Account row opens the Account / Profile screen (owner 2026-12-10).
- **FR-003**: Rows MUST be shown as grouped sections, one shared grouped surface per section with subtle dividers between rows, a small section title above each group of two or more rows (the sync row's group and the one-row account group have none, FR-004a, owner 2026-12-10), no card per row, and no helper copy beyond row labels (DESIGN.md §35). Existing shared row/group components MUST be reused; no new duplicate pattern.

**Sync status (moved into Settings, owner decision 2026-12-09)**

- **FR-004**: The sync status indicator MUST be removed from Home, Persons, Transactions and Occasions. Settings MUST be the only screen that shows it. Per-record pending / needs-review badges are not affected.
- **FR-004a**: In Settings the indicator MUST be a row directly under the header, first on the screen and above the الحساب section, on its own grouped surface with **no section heading** (owner decision 2026-12-09), in the same visual language as the other Settings rows (same row height, padding, icon size and colour, text style, divider-free single row, chevron only when the row has an action). It replaces the full-width strip look on this screen.
- **FR-004b**: The row MUST be shown only when there is something to say (owner decision 2026-12-09, revised after implementation): pending (offline or waiting) with the count, syncing with the percent and a thin progress bar along the row's bottom edge, and while they last needs review with the count, sign in required, deletion pending and account deleted. When the state becomes synced from a shown state (for example a sync finishing), the row MUST show the synced state for about 2 seconds and then disappear on its own; the duration is one named constant in code. When Settings opens with everything already synced, or with no connection and nothing waiting, nothing blocked and no pause, there MUST be no row. State priority and which count is shown MUST stay as today; there is no separate offline state.
- **FR-004c**: Every existing indicator text MUST stay exactly as it is, including the two-form count wording (Arabic: the "few" form for 3–10, the base form otherwise; English: the "one" form for 1, the base form otherwise). The only new texts are the synced state's text, "كل تعديلاتك متزامنة" / "All changes synced" (owner-approved 2026-12-09), shown only during the short confirmation after a sync finishes (FR-004b), and its accessible label (same text). The synced text is the same online and offline; there MUST be no offline-specific text and no last-sync time.
- **FR-004d**: Tapping the row MUST do exactly what tapping the strip does today in each state: pending → the foreground-only notice dialog; needs review → Needs Attention screen; sign in required → the sign-in help dialog with "Sign in"; deletion pending → the deletion status check with its existing outcome dialogs; account deleted → the keep/remove dialog. Syncing and synced MUST have no action.
- **FR-004e**: The row MUST keep today's accessibility behaviour: polite live announcement of state changes, accessible label = visible text (the static "Syncing" label while syncing), button role only when it has an action.
- **FR-005** (revised by the owner 2026-12-09): Settings MUST show every export row in the export's order and grouping. Rows that are not built — اللغة, النسخ الاحتياطي (toggle), استعادة البيانات, تصدير البيانات, سياسة الخصوصية, الدعم والمساعدة — MUST look like the other rows (icon, chevron; the backup row shows its toggle, off) and, when tapped, MUST show the app's existing toast with the one text "لسه هيتعمل" / "Coming soon". They MUST NOT navigate anywhere or change any state; the backup toggle MUST stay off.

**Rows**

- **FR-006 (Account)**: Section الحساب MUST have the row "الحساب والملف الشخصي" / "Account and profile", which opens the existing Account / Profile screen unchanged.
- **FR-007 (Appearance)**: Section التفضيلات MUST have the row "المظهر" / "Appearance" with a three-option inline control: "تلقائي" / "System" (English label: owner decision 2026-12-10), "فاتح" / "Light", "داكن" / "Dark", with Automatic as the default.
- **FR-008**: Changing the appearance MUST apply immediately to every screen, sheet, dialog, toast and the status bar, without a restart. Automatic MUST follow the phone's mode live; Light and Dark MUST ignore it.
- **FR-009**: The appearance choice MUST be stored on this phone only (owner decision 2026-12-09) and MUST NOT be written to or read from the server profile's `theme` field, which stays unused. A reinstall or a new phone starts on Automatic. The choice MUST survive app restarts, apply from the first screen drawn at start (no visible flash of the other mode beyond the platform's own launch screen), work offline, and stay the same across sign-out and account switches.
- **FR-010 (Version)** (revised by the owner 2026-12-10): the About screen MUST show, at its end, "الإصدار" / "Version" with the app's configured version in x.y.z form, and under it the update number, which spec 017 FR-022 covers (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md); before, the version alone was the last line). Digits are Western and the value reads left-to-right in both languages. 010 does not change the version and adds no rule for when to raise it.
- **FR-011 (About)**: Section عن التطبيق MUST have the row "عن نُقْطَة" / "About nuqta", opening the About screen.
- **FR-012 (Delete account)** (revised by the owner 2026-12-09): Settings MUST show a حذف الحساب row in the الخصوصية section with the export's red styling (destructive icon, label and chevron). Tapping it MUST open the same confirmation dialog as the Account screen and, on confirm, run the same deletion flow with the same outcomes and failure message. The Account screen's own delete button stays unchanged.
- **FR-013 (Privacy policy, Support)** (revised by the owner 2026-12-09): Settings MUST show the سياسة الخصوصية row (الخصوصية section) and the الدعم والمساعدة row (عن التطبيق section). Neither is built: both show the coming-soon toast (FR-005).

**About screen and credit**

- **FR-014**: The About screen MUST be a pushed screen with a back action and no tab bar. It MUST show the app name "نُقْطَة" / "nuqta" and a link "حقوق الأيقونات" / "Icon credits" (wording owner-approved 2026-12-09) that opens a sheet with a link to the licence and exactly: "Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified." The credit line MUST appear word for word in both languages and read left-to-right. (Corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md); before, the line was on the page itself.)
- **FR-015** (corrected 2027-01-02, [spec 022](../022-support-and-about/spec.md)): From top to bottom, the About screen MUST show: the app's mark, name, tagline and maker; the buttons Share, Website and Contact; the description in two paragraphs, from the locale files (`settings:about.p1` and `p2`, Arabic and English); the links Icon credits, App tour and Privacy policy; then the version and the update number (FR-010). Before #119 and #148 it was four paragraphs, with no links and no contact. What each button and link does is in spec 022.

**Language, accessibility, quality**

- **FR-016**: All new user-facing text MUST exist in Arabic and English (except the verbatim credit line) and none MUST be hard-coded. The app language stays fixed to Arabic in 010.
- **FR-017**: Every row and control MUST have an accessible name; the appearance options MUST announce their selected state; touch targets MUST be at least 44 × 44; row icons are decorative and come from the design-system icon set (Solar Broken).
- **FR-018**: Light and dark MUST both meet the existing design tokens; no new colours, fonts or icon packages.

**Tab headers and adds** (owner 2026-12-10)

- **FR-002a**: The root header of all five tabs MUST show the title only, centred vertically with equal space above and below. No header has an add button; Home keeps its account button.
- **FR-019 (FAB)**: Home, Persons, Transactions and Occasions MUST show a 56dp round floating button in the primary colours (the weight of the header button it replaces: navy with a white icon in light; the inverted primary in dark so it stays visible), 16dp from the content's end edge (left in Arabic) and 16dp above the tab bar. Persons → adds a person (icon `userAdd` = `user-plus-rounded`, label "ضيف شخص" / "Add person"); Transactions → records a transaction (bill-plus, "سجّل معاملة" / "Record transaction"); Occasions → adds an occasion (`gift`, no plus, "ضيف مناسبة" / "Add occasion"); Home → opens a sheet with three rows in this order: سجّل معاملة, ضيف شخص, ضيف مناسبة, each opening its form (plain plus, "إضافة" / "Add"). Settings has no FAB. Every list under a FAB MUST end with enough bottom space that the FAB never covers the last row. *Colours and icons superseded by owner 2026-12-12: `#101827` with a white plus in light, `#F5F7FA` with a `#101827` plus in dark, no border, on every screen, including Person and Occasion Details.*

### Key Entities

- **Appearance preference**: the user's chosen mode on this device — one of Automatic, Light, Dark; default Automatic; kept on the device only. Not the server profile's `theme` field (see Assumptions).
- **App version**: the x.y.z version defined in the app's configuration; read-only in the app.
## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The Settings tab opens a working screen in 100 % of taps; zero "coming soon" toasts remain anywhere in the tab bar.
- **SC-002** (revised 2026-12-09): Each of the 6 unbuilt rows shows the coming-soon toast in 100 % of taps and never navigates or changes state; every other row with a chevron does its action; the only rows without a tap action are the read-only ones (the sync row while syncing or synced; Appearance and Backup act through their controls), and they show no chevron (each shown row is checked by tapping it on the phone).
- **SC-003**: After picking Light or Dark, every screen visited (all five tabs, a details screen, a form, a sheet, a dialog, About) shows the chosen mode within 1 second, and the choice is still applied after a cold restart with no connection.
- **SC-004**: With Automatic selected, toggling the phone's mode changes the app's mode within 2 seconds on every open screen.
- **SC-005**: The About screen shows the credit line character for character as in 009 FR-014, in both the Arabic and English builds.
- **SC-006**: The version row shows exactly the app's configured version (x.y.z) in every build checked.
- **SC-007**: The existing test suite stays green, with 0 type and lint errors, and the appearance choice logic (default, save, restore, follow-phone vs fixed) has its own automated check.
- **SC-008**: On the phone, 0 of the four tabs (Home, Persons, Transactions, Occasions) show a sync strip or row in any state; Settings shows the sync row in 100 % of visits while there is something to say (pending with count, syncing with percent and bar, needs review); after a sync finishes on Settings the synced state shows for about 2 seconds and then the row is gone; and opening Settings with everything already synced shows no row in 100 % of visits.
- **SC-009**: Every existing indicator text renders identically in Settings to today, for counts 1, 2, 3, 10 and 11 in both languages, and each state's tap leads to the same dialog or screen as today.
## Assumptions

- **Appearance is stored on this phone only, not on the account** (owner-confirmed, Clarifications 2026-12-09). The server profile's `theme` field is left as it is and unused. Reason: writing it needs a connection, profile data is not part of the offline-first sync approved in 004, and the app targets one active device per account. A reinstall or a new phone starts on Automatic.
- **Accepted trade-off of the sync move (owner decision)**: with the indicator only in Settings, problem states (needs review, sign in required, deletion pending, account deleted) are no longer visible on the four main tabs; users see them on per-record badges and in Settings. Self-opening dialogs (confirmed-deletion keep/remove) are unaffected.
- **Other documents that stated the old placement**, each given a dated note pointing to this spec (wording elsewhere untouched): 004 `spec.md` FR-021 (the app-wide state is now shown in Settings only, synced shown), 004 `contracts/ui-states.md` (heading "one instance under the tabs header" and synced row "hidden"), 008 `spec.md` FR-013 and its "Sync review needed" edge case, 008 `contracts/home-ui.md` (Home order lists the sync indicator), and `specs/DESIGN.md` §43 "Sync state" (strip under the tabs header, hidden when synced). 006 FR-023 names "the existing sync indicator" without a place and needs no note. The notes say the change takes effect when 010 ships.
- The version number itself (0.1.0) is not changed by 010; when to raise it stays the owner's call.
- The display-name editing that DESIGN.md §36 "defers to Settings" is **not** in 010: the export has no such row. It stays deferred.
- Currency, notifications and any other preference not in the export are not added.
- Arabic copy for row labels comes from the export; English row labels are agent-written for owner review. The synced-row text and the "Icon credits" heading are owner-approved (Clarifications 2026-12-09).
- Superseded 2026-12-10 (owner): the Settings header has no account button; the Account row is the only way into the profile from Settings.
- The feature branch is based on `origin/master` at 12652b6 (009 merged via PR #4); 010 relies on 009's icon component and the Solar settings gear.
- The nav-bar trial and any tab rename stay out of scope.
