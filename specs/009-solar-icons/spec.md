# Feature Specification: Solar Icons (Broken)

**Feature Branch**: `feature/009-change-icons` (named by the owner; see Constitution note)

**Created**: 2026-12-09

**Status**: Draft (waiting for owner approval)

**Input**: User description: "Replace the app's icons with Solar Icons, Broken style, through the npm package @solar-icons/react-native 2.8.0, behind one design-system Icon component. Broken for normal use, Bold for the active bottom tab. CC BY 4.0 attribution is required. No layout, colour or copy change." Amended by the owner on 2026-12-09: the app ships one icon package. Baby maps to Solar's user-heart as a closest match, and lucide-react-native is removed.

## Context

Today every icon comes from one third-party icon library (lucide-react-native): **42 distinct icons
in 27 source files**. That is 26 tracked files plus the git-ignored local preview
`src/dev/DesignSystemPreview.tsx`. There is no shared icon component: each screen picks its icon
straight from the library. Nine test files mock that library.

The owner wants the whole app on Solar Icons, Broken style, behind one design-system Icon component,
so that the set can be changed later in one file.

The earlier Iconsax route for this feature was dropped. Its spec, branch and notes are removed, so
this spec reuses number 009.

### Facts checked against the published package (2.8.0, read from the npm tarball, not installed)

- **Licence.** The package code is MIT. The artwork is CC BY 4.0 by 480 Design (its `LICENSE-THIRD-PARTY` file says so). That licence asks for visible credit.
- **Module format.** The package is ESM only: every icon is a `.mjs` file. It has no native module. Its peer is react-native-svg >= 13; the project has 15.15.4.
- **Per-icon entry points.** Each icon has its own entry point, for example `@solar-icons/react-native/broken/home` and `@solar-icons/react-native/bold/home`.
- **Barrels.** `@solar-icons/react-native/broken` (the style barrel) and the package root import whole collections. The owner measured one barrel import at 1,747 modules and 4.6 MB in the bundle, because Metro does not tree-shake.
- **Icon props.** Each icon accepts a size (default 24), a colour (default: the current text colour) and a stroke width (default 1.5). The box is 24 × 24. Broken icons are stroked with round caps. Bold icons are filled.
- **Accessibility prop.** Passing an `alt` text makes an icon announce itself to screen readers.
- **Names.** Every Solar name in the mapping below exists in the Broken folder. The five tab names also exist in the Bold folder. There is no baby drawing in the package (also none under infant, child, cradle, stroller, kid, toddler or pram). `user-heart` exists in Broken.

## Icon Mapping

Every icon is Broken style unless the Style column says otherwise.

How each row was chosen:
- **Direct**: same meaning and shape.
- **Closest (owner)**: an owner-approved closest match, recorded so a reviewer does not re-open it.
- **Owner**: chosen explicitly by the owner.

Sizes are today's: 24 is the base icon token, 20 is the token − 4, 16 is the token − 8, 32 is the
form identity icon, and 15 is the one hard-coded size in the cash-flow card.

| # | Current icon | Where it is used (role, size) | Solar name | Style | Basis | Clarity note |
|---|---|---|---|---|---|---|
| 1 | AlertTriangle | Sync "needs attention" (status, 16) | danger-triangle | Broken | Direct | — |
| 2 | ArrowDown | Cash-flow "received" tile, inside a tinted circle (status, 15) | arrow-down | Broken | Direct | **Watch**: smallest size in the app; the Broken gap must not read as a defect |
| 3 | ArrowUp | Cash-flow "paid" tile, inside a tinted circle (status, 15) | arrow-up | Broken | Direct | **Watch**: as #2 |
| 4 | ArrowLeft | Header back, left-to-right layout (header action, 20) | arrow-left | Broken | Direct | — |
| 5 | ArrowRight | Header back, right-to-left layout (header action, 20) | arrow-right | Broken | Direct | — |
| 6 | Baby | Occasion type "newborn" (row, 20) | user-heart | Broken | Closest (owner): Solar has no baby, infant, child or cradle drawing; user-heart is the closest that reads as family rather than celebration | — |
| 7 | BookOpen | Home header icon; occasion type "marriage contract" (header 20, row 20) | book | Broken | Closest (owner): Solar has no open book | — |
| 8 | Cake | Occasion type "wedding"; occasion form name field (row 20, form field 20) | cake | Broken | Direct | — |
| 9 | Calendar | Transaction details date row (row, 20) | calendar | Broken | Direct | Shares the drawing with #10, both meaning "date" |
| 10 | CalendarDays | Date fields in forms; date picker sheet title (form field 20, header 20) | calendar | Broken | Direct (Solar's calendar already shows day dots) | — |
| 11 | CalendarHeart | Occasion type "other" (row, 20) | calendar-mark | Broken | Closest (owner) | — |
| 12 | Check | Save button; selected option; filter chips (button 20, row 20) | check | Broken | Direct | **Watch**: the Broken tick is split in two; check at 16–20 that it still reads as one tick |
| 13 | ChevronLeft | Row chevron (right-to-left), compact header back (left-to-right), date picker month, sync bar (row 16, header 24, button 16) | alt-arrow-left | Broken | Direct | — |
| 14 | ChevronRight | Same places, other direction | alt-arrow-right | Broken | Direct | — |
| 15 | ChevronsLeft | Date picker year navigation (button, 16) | double-alt-arrow-left | Broken | Direct | — |
| 16 | ChevronsRight | Date picker year navigation (button, 16) | double-alt-arrow-right | Broken | Direct | — |
| 17 | Clock | Sync "waiting"; deletion pending (status, 16) | clock-circle | Broken | Direct | — |
| 18 | CloudOff | Sync "offline, pending"; account deleted (status, 16) | cloud-off | Broken | Direct: a cloud with a slash (cloud-cross draws a cross instead) | — |
| 19 | Gem | Occasion type "engagement" (row, 20) | diamond | Broken | Direct | — |
| 20 | Gift | Occasion type "birthday" (row, 20) | gift | Broken | Direct | — |
| 21 | HeartHandshake | Person form relation field (form field, 20) | hand-shake | Broken | Closest (owner) | — |
| 22 | House | Home tab (tab, 24) | home | Broken inactive, **Bold active** | Owner | — |
| 23 | Info | Form screen notice (status, 16) | info-circle | Broken | Direct | — |
| 24 | LogIn | Sync "sign-in required" (status, 16) | login-2 | Broken | Direct: an arrow entering a rounded door (login is an arrow and a curve with no door frame) | Not mirrored, as today |
| 25 | NotebookText | Notes card (row, 16) | notebook | Broken | Direct | — |
| 26 | PartyPopper | Occasions tab; occasion field and filter; transaction details occasion row (tab 24, form field 20, row 20) | confetti | Broken; **Bold active** on the tab | Owner | — |
| 27 | Pencil | Edit action in Person and Occasion details (header action, 20) | pen | Broken | Direct | — |
| 28 | Phone | Call action in Person details; person form phone field (button 20, form field 20) | phone | Broken | Direct | — |
| 29 | Plus | Add buttons on Home, Occasions, Transactions, Person details (button, 16–20) | add-circle | Broken | Closest | Owner change 2026-12-09 after the phone pass: Broken `add` read as "-|-" beside an Arabic label; the closed circle keeps the plus readable at 16–20 px |
| 30 | ReceiptText | Transactions tab; Transactions header icon (tab 24, header 20) | bill-list | Broken; **Bold active** on the tab | Owner | — |
| 31 | RefreshCw | Sync "syncing" (status, 16) | refresh | Broken | Direct | — |
| 32 | Search | Search field (form field, 20) | magnifier | Broken | Direct | — |
| 33 | Settings | Settings tab (tab, 24) | settings | Broken; **Bold active** on the tab | Owner: the gear matches the "Settings" label; a person drawing there reads wrong | The tab is "coming soon" today, so it is always dimmed Broken and its Bold is not shown yet |
| 34 | SlidersHorizontal | Filter buttons; search field filter (button 20, form field 20) | tuning-2 | Broken | Two sliders (owner, 2026-12-30; it was tuning-4). The import review's columns button keeps tuning-4 | — |
| 35 | SquarePen | Notes field in the three forms (form field, 20) | pen-new-square | Broken | Direct | — |
| 36 | Tag | Occasion type selector (form field, 20) | tag | Broken | Direct | — |
| 37 | User | Person field and filter; transaction details person row (form field 20, row 20) | user | Broken | Direct | — |
| 38 | UserPlus | Add person on Home and Persons (button / header action, 20) | user-plus-rounded | Broken | Direct | Owner change 2026-12-09: rounded, to sit with user-rounded and users-group-rounded |
| 39 | UserRound | Home header account button (header action, 20) | user-rounded | Broken | Direct | Owner change 2026-12-09: back to the approved user-rounded; user-circle added a frame the family does not have |
| 40 | Users | Persons tab; Persons header icon (tab 24, header 20) | users-group-rounded | Broken; **Bold active** on the tab | Owner | — |
| 41 | Wallet | Cash-flow card header (status, 24) | wallet | Broken | Direct | — |
| 42 | X | Close in sheets and full-screen headers; clear in the search field (header action 20–24, form field 20) | close | Broken | Direct | — |

**Count**: all 42 current icons move to Solar, using 41 distinct Solar names, because #9 and #10
share `calendar`. The app ships one icon package.

**Roles with no icon today**: empty states (the shared empty-state component draws no icon), so that
role needs no check.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The whole app shows Solar Broken icons (Priority: P1)

A user opens any screen in Arabic or English, dark or light mode, and sees Solar Broken icons
wherever icons appear today: tabs, headers, rows, buttons, status, form fields and sheets. Every
icon is in the same place and at the same size, coloured like the text around it.

**Why this priority**: This is the feature.

**Independent Test**: Walk every screen in the four combinations (Arabic/English × dark/light). No
old-style icon remains. Every icon is visible. Nothing else has moved or changed.

**Acceptance Scenarios**:

1. **Given** light mode, **When** any screen with icons opens, **Then** every icon is visible in the text colour around it.
2. **Given** dark mode, **When** the same screens open, **Then** every icon is visible in the dark-mode text colour.
3. **Given** a muted or disabled element (for example the "coming soon" tab), **When** it is shown, **Then** its icon uses the same muted colour as today.
4. **Given** the occasion type "newborn", **When** it is shown, **Then** it uses Solar's user-heart in Broken, like the other occasion types.
5. **Given** any screen, **When** it is compared with the current build, **Then** spacing, sizes, colours and text are unchanged.

---

### User Story 2 - The active bottom tab is filled (Priority: P1)

A user moves between the bottom tabs. The active tab shows the Solar Bold icon and the other tabs
show the Broken icon. The labels, the 44 × 44 minimum targets, and the five tabs and their order
stay as they are.

**Why this priority**: The tab bar is on every main screen, and the owner asked for this behaviour.

**Independent Test**: Tap each routed tab in both languages and both modes. Only the selected tab is
filled, the label weight still marks it, and the screen reader still announces "selected".

**Acceptance Scenarios**:

1. **Given** Home is selected, **When** the tab bar shows, **Then** Home is Bold and the other tabs are Broken.
2. **Given** a tab is tapped, **When** it becomes active, **Then** its icon changes from Broken to Bold of the same Solar name.
3. **Given** the "coming soon" Settings tab, **When** it is shown, **Then** it stays dimmed and Broken, as today.

---

### User Story 3 - Direction-bearing icons point the right way (Priority: P1)

An Arabic user (right to left) sees "back" and "previous" point to the right, and "forward" and
"next" point to the left. An English user sees the opposite. This matches today's behaviour.

**Why this priority**: The app is Arabic-first, so a wrong-way arrow breaks navigation sense.

**Independent Test**: In both languages, check the back arrow on a details screen, the chevron on a
list row, the month and year buttons in the date picker, and the chevron on the sync bar.

**Acceptance Scenarios**:

1. **Given** Arabic, **When** a details screen opens, **Then** the back arrow points right.
2. **Given** English, **When** the same screen opens, **Then** the back arrow points left.
3. **Given** the date picker in Arabic, **When** it opens, **Then** previous month and previous year point right, and next points left.
4. **Given** a list row in either language, **When** it shows, **Then** its chevron points toward the reading end, as today.

---

### User Story 4 - The icon set can be changed in one place (Priority: P2)

A developer can swap one icon, or the whole set later, by editing one design-system file. No screen
needs editing.

**Why this priority**: This is the owner's reason for the single entry point. It has no direct effect on end users.

**Independent Test**: Search the screens and components for direct icon-library imports. The only
ones should be in the design-system icon entry point.

**Acceptance Scenarios**:

1. **Given** the finished feature, **When** the code outside the icon entry point is searched, **Then** no file imports Solar or lucide-react-native.
2. **Given** the finished feature, **When** every Solar import is searched, **Then** each one names a single icon by its own entry point. None uses the style barrel or the package root.

### Edge Cases

- The smallest icons (15 px cash-flow arrows, 16 px status, row and compact-button icons) are where the Broken gaps could look like rendering faults (#2, #3, #12, #29). Check these at real size on the phone.
- The Bold variant is filled, not stroked. The stroke width does not apply to it, and its colour still follows the text colour.
- Non-directional icons (calendar, phone, login, wallet and so on) are not mirrored in right-to-left, matching today.
- Screen readers must announce the same labels as today. Icons that are decorative now stay decorative and must not gain their own spoken label.
- An icon name the entry point does not know must fail during type checking and tests, never render a blank space silently.
- One accidental barrel import would add about 4.6 MB to the app (FR-003). It must be caught by a check, not by a reviewer's memory.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The design system MUST provide one icon entry point. Every screen and component MUST show icons only through it. No screen or component may import Solar or lucide-react-native directly.
- **FR-002**: The icon entry point MUST be the only place that maps an icon name to its drawing, so the set can be swapped by editing that one file.
- **FR-003 (import rule)**: Every Solar icon MUST be imported from its own per-icon entry point (`@solar-icons/react-native/<style>/<name>`, for example `@solar-icons/react-native/broken/home`). Importing from the style barrel (`@solar-icons/react-native/broken`, `.../bold` and so on) or the package root (`@solar-icons/react-native`) is **forbidden**: Metro does not tree-shake, and one barrel import pulls about 1,747 modules (4.6 MB) into the bundle. An automated check (lint rule or test) MUST fail when a barrel or root import appears anywhere in the app source.
- **FR-004**: Broken MUST be the default style for every icon in the app. The active bottom tab is the only place Bold appears. If a chosen Solar drawing has no Broken variant, the closest drawing that has one MUST be used, still in Broken. Linear, Outline, Bold or any other style MUST NOT be mixed in, so the set looks the same on every screen. There are no exceptions.
- **FR-005**: Every stroked icon MUST be drawn with stroke width **1.75**, passed explicitly to match the design tokens (Solar's default is 1.5). Caps and joins stay round, as Solar draws them.
- **FR-006**: Icon colour MUST come from the current text colour and the existing colour tokens, in dark and light mode. Icon size MUST come from the existing icon size token and its current offsets (24, 20, 16, 32), with no visible size change. The one hard-coded 15 px cash-flow size stays: this feature changes no layout.
- **FR-007**: Each icon MUST be the Solar name and style in the Icon Mapping table. The closest matches recorded there (Baby → user-heart, BookOpen → book, CalendarHeart → calendar-mark, HeartHandshake → hand-shake, SlidersHorizontal → tuning-2, tuning-4 until 2026-12-30) are approved and not to be re-opened in review.
- **FR-008 (Baby, closest match)**: The occasion type "newborn" MUST use Solar's `user-heart` in Broken. Solar has no baby, infant, child or cradle drawing, and user-heart is the closest one that reads as family rather than celebration. It is recorded as a closest match like book, calendar-mark, hand-shake and the tuning icons, and is not to be re-opened in review.
- **FR-009**: The bottom navigation MUST show the Broken icon for inactive and "coming soon" tabs, and the Bold icon of the same name for the active tab. The tab icons are home, users-group-rounded, bill-list, confetti and settings. Labels, the 44 × 44 minimum target, the five tabs, their order and the "selected" announcement MUST stay as they are.
- **FR-010**: Direction-bearing icons (arrows, chevrons, double chevrons) MUST point the same way as today in both layouts. Non-directional icons MUST NOT be mirrored.
- **FR-011**: Each role (tab, header action, row, button, status, form field) MUST be checked on a phone at its real size in both modes. Any icon noticeably less clear than today MUST be reported to the owner. Pre-flagged: #2, #3, #12, #29.
- **FR-012 (dependency)**: `@solar-icons/react-native` **2.8.0** MUST be the app's only icon package. lucide-react-native MUST be removed from the dependencies once nothing imports it. No other icon package may be added.
- **FR-013 (tests)**: The test suite MUST handle the ESM-only Solar package, either with the same kind of mock the nine test files use today for lucide-react-native or by letting the test transform include it. The nine `lucide-react-native` mocks MUST be removed together with the package. All existing tests MUST stay green. Tests that read icon identities (for example the occasion type icon test) MUST be updated to the new names.
- **FR-014 (attribution, requirement)**: The exact line **"Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified."** MUST be added to the project README in this feature. It MUST also be added to the Settings credits screen when that screen ships; that screen is not part of this feature.
- **FR-015**: Layout, colours, copy and translations MUST NOT change. Only icon drawings change.
- **FR-016**: The git-ignored local preview (`src/dev/DesignSystemPreview.tsx`) MUST also use the icon entry point, so it keeps working. It stays git-ignored.
- **FR-017**: Decorative icons MUST NOT be given a spoken label (Solar's `alt` text). Screen-reader output stays as today.

### Key Entities

- **Icon name**: a stable app-level name per purpose (for example "back", "add", "person"), used by screens instead of a library icon.
- **Icon variant**: Broken (default) or Bold (active tab only).
- **Icon source**: the Solar per-icon entry point for that name and variant.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0 screens or components outside the icon entry point import an icon library directly (today: 27 files).
- **SC-002**: 0 barrel or package-root imports of Solar in the app, enforced by an automated check that fails on one.
- **SC-003**: All 42 current icons follow the approved mapping, all of them on Solar (41 distinct names), and the old icon library is no longer a dependency.
- **SC-004**: The full automated suite passes with 0 failures, and the passing count is not lower than before.
- **SC-005**: The release app shrinks, because the whole old icon set leaves the bundle and only the Solar icons in use are added. The plan sets the exact check after measuring the current build.
- **SC-006**: On a phone pass covering all 4 combinations (Arabic/English × dark/light), 100% of icons are visible, 100% of direction-bearing icons point correctly, and only the active tab is filled.
- **SC-007**: In a side-by-side comparison with the current build, no screen shows a layout, colour or text change.
- **SC-008**: The README contains the exact attribution line.

## Assumptions

- **README**: the repo has no root README today, only the tool-generated `.expo/README.md`. This feature creates a root `README.md` that holds at least the attribution line. A fuller README is out of scope.
- **Settings credits screen**: it does not exist yet (the Settings tab is "coming soon"). The attribution there belongs to that future feature, which must carry FR-014's line.
- **"Some icons modified"**: drawing at stroke 1.75 instead of 1.5 is the modification the line refers to.
- **Package resolution**: the project's Expo SDK 57 / React Native 0.86 bundler resolves the package's per-icon entry points. The plan confirms this and the test setup.
- **Calendar (#9, #10)**: both current calendar icons mean "date", so they share Solar's `calendar` (which already shows day dots).
- **One style**: Broken is the default for every icon, and Bold appears only on the active bottom tab. A drawing with no Broken variant is replaced by the closest drawing that has one, still in Broken. No Linear, Outline or Bold icon is mixed in anywhere else, and there are no exceptions. Every name in the mapping has a Broken variant today, so no row needs this fallback yet.
- **Settings tab icon (#33)**: the Solar settings gear, matching the "Settings" label. The Home account button (#39) uses user-rounded, with no frame (owner change 2026-12-09). The nav-bar trial, which may rename the tab, is out of scope.
- **Phone pass**: on the owner's Android phone with a build of this branch, as in earlier features. Jest runs are not proof of on-device appearance.
- **No animation**: no icon is animated today, and none will be.

## Constitution note

- **Branch name**: the constitution's branch convention expects `feature/<NNN>-<name>` matching the spec folder (`feature/009-solar-icons`). The owner named the branch `feature/009-change-icons`. The number matches the spec, but the name part (`change-icons`) differs from the folder name (`solar-icons`). This is a deliberate, owner-requested deviation, recorded here as Development Workflow requires.
- **New dependency** (Principle II): justified by the owner. It replaces lucide-react-native, so the dependency count does not grow. The package is pure JS, its one peer is already installed, and FR-003 bounds the bundle cost.

## Out of Scope

- Any layout, spacing, colour, typography, copy or translation change.
- The nav-bar trial, including any tab rename.
- The Settings credits screen itself.
- New icons where none exist today (for example empty states).
- Plan, tasks and implementation (this is the specify stage only).
