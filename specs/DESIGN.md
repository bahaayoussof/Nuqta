# Nuqta Design System

> Status: Approved baseline for implementation
> Product: Nuqta
> Platform: Android-first
> Language: Arabic-first / RTL-first / English-ready
> Theme: Light / Dark / System
> Role: Visual source of truth for implementation together with the approved Component Showcase and approved product screens.

---

## 1. Design Principles

Nuqta should feel calm, clear, lightweight, and personal.

The app is a personal social-money ledger, not banking software and not accounting software.

Core principles:

- One purpose = one shared component.
- Reuse before creating.
- Prefer simple, familiar mobile interactions.
- Keep financial meaning obvious without making the product feel heavy.
- Use semantic design tokens instead of arbitrary values.
- Preserve spatial consistency across all screens.
- Feedback should be immediate and understandable.
- Motion should support understanding, not decorate unnecessarily.
- RTL is a first-class layout direction, not a patch applied later.
- Accessibility is part of the design system, not a separate finishing step.

---

## 2. Source of Truth

When implementation decisions conflict, use this order:

1. Approved Component Showcase
2. `specs/DESIGN.md` (this file)
3. Approved product screens
4. Feature specs

The design exports named below (`files/design/exports/`) were removed on 2026-12-17; they are in
the git history before commit 9ae7259.

Do not invent a new visual treatment for a feature when an approved component already serves the same purpose.

---

## 3. Component Governance

### One purpose = one component

Do not create multiple visual implementations for the same semantic job.

Examples:

- One `Button`
- One `Badge`
- One input family
- One `TransactionRow`
- One `PersonRow`
- One `AppHeader`
- One `BottomNavigation`
- One `BottomSheet` (the only overlay: pickers, forms, confirmations, notices)
- One `StateView` (empty, error and no-results states)

Screen-specific variants are not allowed unless the semantic purpose is genuinely different.

Shared component changes must propagate everywhere that component is used.

---

## 4. Design Tokens

Implementation must use typed tokens.

Do not use arbitrary values inside screens such as:

- random hex colors
- random spacing
- random radii
- one-off shadows
- one-off typography sizes

Token groups should cover:

- colors
- spacing
- typography
- radius
- elevation
- motion
- icon sizing
- component sizing

Exact numeric values should match the approved Component Showcase and visual references.

---

## 5. Color System

Use semantic color roles rather than raw color names in feature code.

Recommended semantic roles:

- `background`
- `surface`
- `surfaceSubtle`
- `textPrimary`
- `textSecondary`
- `textMuted`
- `divider`
- `primary`
- `primaryText`
- `received`
- `receivedSurface`
- `paid`
- `paidSurface`
- `neutral`
- `neutralSurface`
- `destructive`
- `destructiveSurface`
- `focus`
- `error`
- `success`

### Financial semantics

Transaction direction (`TransactionRow`, `MoneyInput`, direction chips):

- Received (`استلمت`): green semantic family (`received`)
- Paid (`دفعت`): red semantic family (`paid`)

Person balance status (`PersonRow`, Balance Summary, balance chips/segments) — balance =
received − paid (formula unchanged); approved 2026-12-03 (spec 005 Q1/R3):

- Positive (> 0) — the user owes the person (`عليك` / `عليك فلوس`): red semantic family (`paid` tokens)
- Negative (< 0) — the person owes the user (`عنده` / `ليك فلوس`): green semantic family (`received` tokens)
- Settled / zero (`خالص`): neutral gray semantic family

Balance color follows who owes whom, not the direction of the transactions behind it. The
`warning` tone stays reserved for sync state (§43) and is not used for balances.

Do not rely on color alone. Text labels must communicate meaning too.

---

## 6. Surface System

Default surfaces:

- neutral surface
- no visible border
- shared radius
- subtle elevation when needed

### Elevation guidance

Use subtle `elevation-1` for standalone hero surfaces such as:

- balance summary
- MoneyInput
- chart container
- major summary card

Dense repeated content should NOT become separate floating cards.

For repeated rows:

- grouped surface
- subtle dividers
- no card-per-row treatment

Borders are reserved for semantic state:

- focus
- error
- selected

Do not place permanent borders around every card or input.

---

## 7. Radius System

Use shared radius tokens.

Important locked rule:

- `badge-radius = 4px`

Badges must not become pill-shaped.

This applies to:

- استلمت
- دفعت
- عنده
- عليك
- ليك فلوس
- خالص
- status badges
- filter badges
- informational badges

Chips and segmented controls may use different radii because they are different components.

---

## 8. Typography

Use a consistent type hierarchy.

Arabic UI font: **Tajawal** (Google Fonts, SIL Open Font License 1.1; approved 2026-10-21,
replacing Noto Sans Arabic).

- Bundled with the app (`assets/fonts/Tajawal/`, licence in `OFL.txt` beside the files); never
  rely on a system Arabic font, and do not substitute Cairo, Noto Naskh Arabic or another family.
- Weights in use: Regular 400, Medium 500, Bold 700. Tajawal has no SemiBold, so tokens at 600
  render with Bold.
- Applies to the Arabic UI, including Latin names, emails and digits shown inside it. The English
  UI keeps the platform system font.
- Sizes, line heights and weights come from the typography tokens; the font family is one token
  applied by every text style.

Recommended semantic levels:

- screen title
- section title
- body
- body strong
- secondary
- caption
- amount large
- amount medium
- button label

Rules:

- Arabic text must remain highly readable.
- Financial amounts may be visually stronger than surrounding text.
- Avoid oversized headings in auth/settings screens.
- Avoid using multiple font sizes for the same semantic role.
- Currency is smaller than the numeric amount when shown together.
- Transaction rows show the amount in the primary text colour and the currency in muted grey, and
  the Home and person heroes show the currency in muted grey, so the screen doesn't carry too many
  colours (owner, 2026-12-14). Elsewhere the currency takes its amount's colour.

---

## 9. Iconography

Use one icon family only.

Approved implementation direction:

- Lucide React Native

Rules:

- do not mix icon families
- do not create custom SVG assets for common UI icons
- keep stroke weight visually consistent
- mirror directional icons appropriately in RTL
- non-directional icons should not be mirrored

---

## 10. Input System

All form controls belong to one shared input family.

This family includes:

- `TextInput`
- `PhoneInput`
- `NotesInput`
- `SearchInput`
- `MoneyInput`
- `FormSelector`
- date selector
- person selector
- occasion selector

### Default style

- no permanent visible border
- neutral surface
- subtle elevation
- shared radius
- shared internal padding
- shared label style
- shared helper/error style

### Focus state

May use:

- subtle focus ring
- semantic focus border

### Error state

May use:

- error ring/border
- concise localized helper text

### NotesInput

`NotesInput` is a multiline variant of the same input family, not a separate visual system.

### FormSelector

Selectors must visually belong to the same family as text fields.

Do not create outlined selector cards.

Shared `FormSelector` row (approved for Occasions 2026-10-22; reused by Transactions §26/§30), reference the `add_edit_occasion_unified_inputs` export:

- a row of the grouped form surface below, same padding (`space4`) and focus/error ring treatment as a grouped `TextInput`
- layout (Stitch export variant, approved 2026-10-25): one horizontal row — at the start a rounded icon well (36 dp, radius `md`, `surfaceSubtle`, non-directional Lucide icon in `textSecondary`) · beside it a text column with the label stacked over the value · direction-aware chevron at the end (mirrors with the app language). Selector rows differ from text-field rows on purpose: the well marks the row as a picker, not a typing field
- label: caption size, medium weight, muted text (`*` for required, `(اختياري)` for optional)
- value: body strong, `textPrimary`; when nothing is chosen, a placeholder (body, `textMuted`)
- the text column aligns to the start edge (RTL right, LTR left), also for a Latin value in RTL
- error helper text under the value inside the same text column
- the whole row is one button (`accessibilityRole="button"`; label = field label + value or placeholder; hint `اضغط للاختيار`), ≥ 44 dp
- it opens a `BottomSheet` (§22) with the choices; a selector never shows a preselected value unless the user (or the saved record) chose it

Date selector = `FormSelector` opening the shared `DatePickerSheet`: a month calendar inside the `BottomSheet` (icon `CalendarDays`, title of the field); header row with previous-year / previous-month · month + year label (app language) · next-month / next-year icon buttons (chevrons mirror, each labelled); weekday row starting Saturday in Arabic and Sunday in English; 7-column day grid; today marked with a ring; the selected day `primary` background with `primaryText`; tap a day = choose and close; a `neutral` `مسح التاريخ` button only when a date is set; close/back/scrim discard. Month and weekday names follow the app language, not the device. Dates display as `12 يوليو 2025` (Latin digits).

### Grouped form surface

Visual reference: the `add_edit_person` export, the `add_edit_occasion_unified_inputs` export (same pattern in both, so it is a shared input-family presentation, not a per-screen style).

- all fields of a form sit in ONE grouped surface (`surface`, radius `lg`, subtle elevation), separated by subtle dividers — no card per field, no border per field
- each field row: padding `space4`; caption-size label in muted secondary text above the value (required marker `*` after the label; optional fields say `(اختياري)` in the label)
- a leading, non-directional icon at the start of the value line (Lucide, muted)
- the input itself has no surface, border or ring of its own inside the group; focus/error states use the input family's semantic focus/error treatment on the row
- the error helper text appears under the field's value line inside the same row
- primary save action sits in a footer pinned to the bottom of the screen (full-width shared `Button`, primary), above the keyboard

`FormScreen` is the shared Add/Edit layout around this surface, used by Add/Edit Person (§32), Add/Edit Occasion (§34) and Support: a full-width live hero (`FormHero`, §34) or, in Support, a centered decorative identity header (circular `surfaceSubtle` icon well + muted caption, hidden from accessibility), the grouped form surface, an optional info note (`Info` icon + muted text; Add/Edit Person has none), and the pinned footer (save error text announced as an alert, primary `Button` with `Check`), lifted above the keyboard. Only the icon, the copy and the fields differ between forms.

---

## 11. Button System

Use one shared `Button` component.

Supported semantic variants should include at least:

- primary
- secondary
- neutral
- destructive-outline

Rules:

- primary action should be visually obvious
- avoid multiple primary actions competing on one screen
- destructive actions must use the shared destructive treatment
- delete actions must not appear as casual plain text links
- do not create screen-specific button styles

### Delete action

Use:

- shared `Button`
- destructive-outline variant

Do not use:

- filled primary style
- plain text link as the main destructive action

---

## 12. Badge

One shared `Badge` component.

Required semantic variants:

- received (green) — transaction `استلمت`; negative balance `عنده` / `ليك فلوس`
- paid (red) — transaction `دفعت`; positive balance `عليك` / `عليك فلوس`
- neutral / settled

Balance-status → tone mapping: §5 (approved 2026-12-03, spec 005 Q1/R3).

- informational where approved

Locked rule:

- radius = 4px

Do not repeat a numeric amount inside a badge when the amount is already shown nearby.

---

## 13. SegmentedControl

Use for mutually exclusive short choices.

Primary known use:

- استلمت
- دفعت

Rules:

- one component
- selected state must be obvious
- must work correctly in RTL
- avoid recreating segmented controls per screen

Visual (reference: the `filter_bottom_sheet_canonical` export): one `surfaceSubtle` track, radius `md`, inner padding `space1`, equal-width segments; selected segment `surface` with subtle elevation, `textPrimary`, bold; unselected `textSecondary`. A segment may carry a small leading status dot (`received` / `paid` / `neutral`) — the label always carries the meaning, never the dot alone. Second known use: the Persons balance filter (`الكل` / `عنده` / `عليك` / `خالص`, approved 2026-10-21).

---

## 14. MoneyInput

One canonical `MoneyInput` component.

Layout:

- small top label: `المبلغ`
- large centered amount
- smaller currency beside amount
- subtle decorative circle partially entering from a corner
- small semantic helper/status under the amount

Semantic states:

### Received

Helper example:

- `سيُسجّل المبلغ كمبلغ مستلَم`

Use green semantic accent.

### Paid

Helper example:

- `سيُسجّل المبلغ كمبلغ مدفوع`

Use red semantic accent.

Rules:

- same layout in received and paid states
- same dimensions
- same padding
- same type scale
- same currency placement
- same decorative-shape position
- only semantic color/helper changes
- no permanent colored border
- focus may add a subtle ring
- must still look editable
- Arabic currency label: `ج.م`

Do not use `EGP` in the Arabic UI, except on the Home and person heroes, which show `EGP` in both
languages (owner choice).

Props (contract, spec 005 `contracts/ui-screens.md`): `value: string` (raw typed text, parsed by
`parseAmount` on save), `onChangeText`, `direction: 'RECEIVED' | 'PAID'` (tone `received` / `paid`
tokens only), `error?: string` (inline, under the helper), `label`, `currency`, `helper`. Amount
text and currency start-aligned per language direction (RTL), numeric keyboard.

---

## 15. TransactionRow

There is ONE canonical `TransactionRow`.

It must be reused in:

- Home recent transactions
- Person Details history
- Transactions List
- future transaction histories

It must not have screen-specific visual variants.

Supported semantic states:

- received
- paid

Typical content:

- person name
- amount
- badge
- metadata line

Example metadata:

- occasion
- relative date or formatted date

Example:

- محمد طارق
- 1,000 ج.م
- استلمت
- فرح إسلام • منذ يومين

The row layout must remain consistent everywhere.

Props (contract, spec 005): `personName`, `amountMinor` (via `formatAmount` + currency label),
`direction` (badge `استلمت` green `received` / `دفعت` red `paid`), `occasionTitle?` (omitted with
its separator when none), `date` (`formatCalendarDate`, no relative dates in 005), `syncState?`
(existing sync badge when not synced), `onPress`. Start: name + metadata line `occasion • date`;
end: amount over the badge.

---

## 16. PersonRow

`PersonRow` is a distinct semantic component from `TransactionRow`, but both belong to the same visual row family.

Visual reference: the `persons_list_canonical` export.

Content:

- person name
- secondary caption line (stored relationship, when saved)
- balance amount
- balance badge

Layout (RTL shown; mirrors in LTR):

- one row inside the grouped list surface, padding `space4`, subtle divider between rows
- start side: person name (body strong, `textPrimary`, one line, ellipsis); below it, when the person has a relationship, the caption line (caption, `textMuted`, one line, ellipsis)
- end side, stacked and end-aligned: amount on top, badge below (gap `space1`)
- amount: number only in the row — no currency label (the export shows none); strong weight, tabular digits; color by status (§5): positive `paid`, negative `received`, zero `textMuted`
- badge: shared `Badge`, 4px radius, semantic surface tone of the status
- the whole row is one pressable target opening Person Details

The export's caption line is `relationship • last activity / last occasion` (e.g. `صديق مقرب • آخر تعامل منذ يومين`). Decided (scope revision 2026-10-21, DA4): the caption shows the stored relationship only, hidden when there is none. The `• last activity / occasion` part is not stored data; the Transactions feature may add it from real transactions. Never placeholder or sample text.

Do not add by default:

- avatars
- initials
- occasion
- last transaction date
- transaction count
- secondary analytics

Balance badge semantics:

- `عليك` — positive balance (the user owes the person), `paid` (red) family
- `عنده` — negative balance (the person owes the user), `received` (green) family
- `خالص` neutral when zero

(Approved 2026-12-03, spec 005 Q1/R3; replaces the earlier `عنده` positive / `عليك` negative pairing.)

Financial wording must stay consistent with approved domain semantics.

### OccasionRow

`OccasionRow` is the occasion member of the same row family (one purpose = one component; no balance). Visual reference: the `occasions_list` export.

Layout (RTL shown; mirrors in LTR):

- one row inside the grouped list surface, padding `space4`, subtle divider between rows; whole row one pressable target opening Occasion Details; pressed tint `background`
- no icon well (Zaki, 2026-12-25): the type's icon is on the card on top of the list only (§33)
- start, at the row's own padding: title (body strong, `textPrimary`, up to two lines) over the caption `type • date` (caption, `textMuted`; the date is never cut: it moves under the type when the line is too short; omitted when the occasion has none)
- end, before a direction-aware chevron: the occasion's total (`amountSmall`, bold, `textPrimary`) over the number of its transactions in words (caption, `textMuted`, `12 معاملة`); neither without transactions. When beside them the date would not fit on one line, they go under it
- accessibility label: title, type, date, `إجمالي المناسبة` with the amount, count in words

---

## 17. Balance Summary

Canonical Person Details balance summary:

Visual reference: the `person_details_canonical` export.

- top-right label: `صافي الحساب` (start edge; caption/secondary text)
- large centered amount (amount large, colored by status (§5): positive `paid`, negative `received`, zero `textMuted`)
- smaller currency, in the amount's colour (never muted), on the same baseline right after the number in reading order
- centered semantic badge below amount (shared `Badge`, slightly larger padding than in rows)
- padding `space5`, radius `lg`

The export shows a soft blurred green decorative blob in the card corner. It is not adopted: it is decoration only, would need a blur dependency, and would carry status by color alone.

Do not repeat the amount inside the badge.

Status labels (approved 2026-12-03, spec 005 Q1/R3):

- positive balance (the user owes the person): `عليك فلوس`, `paid` (red) family
- negative balance (the person owes the user): `ليك فلوس`, `received` (green) family
- zero: `خالص`, neutral

Do not use:

- `متعادل`

Do not show the old lower breakdown blocks such as:

- استلمت منه
- دفعت له

Surface:

- no visible border
- elevation-1
- shared radius
- calm spacing

---

## 18. AppHeader

One shared `AppHeader`.

Use consistent:

- title alignment
- back action
- close action
- spacing
- safe-area handling

Arabic screens must preserve RTL behavior correctly.

Do not create screen-specific top bars unless the interaction purpose is genuinely different.

---

## 19. BottomNavigation

One canonical `BottomNavigation`.

Order:

1. الرئيسية
2. الأشخاص
3. المعاملات
4. المناسبات
5. الإعدادات

Show it ONLY on root/tab screens:

- Home
- Persons List
- Transactions List
- Occasions List
- Settings

Do NOT show it on:

- Person Details
- Transaction Details
- Add Transaction
- Edit Transaction
- Add/Edit Person
- Add/Edit Occasion
- Occasion Details
- Account/Profile
- Welcome
- Sign In
- Create Account
- Forgot Password
- any bottom sheet

The same exact component must be used everywhere.

Visual (reference: the `persons_list_canonical` export):

- `surface` background with a top hairline `divider`, bottom safe-area inset
- each tab: icon above a caption-size label
- icons (Lucide equivalents of the export's symbols): الرئيسية `Home`, الأشخاص `Users`, المعاملات `ReceiptText`, المناسبات `PartyPopper`, الإعدادات `Settings`
- active tab: `textPrimary`, bold label, filled/stronger icon; inactive: `textMuted`, regular label — active state is never color alone

The export shows all five tabs. Decided (scope revision 2026-10-21, DA6): all five tabs are always shown in the canonical order. A tab whose feature is not built yet is in the **coming-soon state**:

- icon and label in `textDisabled`, regular weight
- announced as disabled (`accessibilityState.disabled`) with the localized hint `قريباً`
- never navigates and never opens a placeholder screen
- on tap shows the shared `Toast` `هذه الميزة قريباً` just above the bar for a few seconds

A feature removes its tab from this state when it ships its screen. Shipped: الرئيسية, الأشخاص, المناسبات (Occasions, 2026-10-22). Still coming-soon: المعاملات, الإعدادات.

---

## 20. SearchInput

Use one shared `SearchInput`.

Rules:

- same input family
- no permanent border
- neutral surface
- shared icon treatment
- localized placeholder
- clear/reset behavior where useful

Do not create separate search styles for Persons, Transactions, or Occasions.

Visual (reference: the `persons_list_canonical` export): `surface` background, radius `md`, subtle elevation, no border; search icon at the start (not mirrored); placeholder in muted text; focus shows the family's subtle focus ring.

Optional filter action (export `tune`): a non-directional Lucide `SlidersHorizontal` icon button at the end of the field (after the clear action when both show), muted, with an accessible label, ≥ 44px hit area. It opens the screen's filter `BottomSheet` (§22). Approved for Persons 2026-10-21 (DA1); Transactions reuses it.

### FilterChips

Quick filters under a SearchInput (reference: `persons_list_canonical`): one row starting at the start edge, gap `space2`, wrapping to a second line if it does not fit (the export scrolls horizontally; React Native's horizontal scroll does not follow the app-language direction, so the row wraps instead); each chip pill-shaped (`radius.full` — chips are a different component from badges, §7), padding `space1` vertical and `space3` horizontal (export `py-1.5 px-3.5` mapped to tokens), caption-size bold label; selected chip `primary` background with `primaryText`; unselected `surface` with subtle elevation and `textSecondary`. Exactly one chip selected; `accessibilityState.selected`. A label may include a count, e.g. `الكل (18)` — counts are derived, never stored or sample numbers. Chips and the filter sheet show the same filter value.

---

## 21. StateView (empty, error, no results)

Every empty, error and no-results state is the one shared `StateView`
(`src/design-system/StateView.tsx`). Only content changes.

- `icon`: a Solar Broken icon from the shared `Icon` registry, size 64, `borderStrong`, no
  circle behind it, never a Bold variant. People `users`, transactions `bill`, occasions
  `calendar`, searches with no match `search`, load errors `alert` (danger triangle).
- Title 17px semibold, centred. Optional body 12.5px muted, line height 1.65, at most two lines.
- Optional `action`: always the one filled primary button (full width of the content column,
  height 46, radius 13). Optional `secondaryAction`: outlined, under it. Outline appears only as
  a second action.
- Centred in the space its parent gives it; list screens make their content container grow
  and centre while a state shows.
- `compact` (title 15, body 12, buttons 42) for a state inside a card or a short sheet: picker
  searches, the Add transaction "no persons" sheet, Person Details balance error.

Inline errors beside a control (form save errors, a sheet's footer error) are not states and
stay as alert text.

---

## 22. BottomSheet

One shared `BottomSheet`. It is the app's only overlay primitive: every picker, form,
confirmation and notice opens in it. There is no separate dialog component.

Known uses:

- transaction filters
- Persons balance filter (approved 2026-10-21)
- Occasion type picker (approved 2026-10-22): title `نوع المناسبة`; content = shared `OptionList` — one row per choice (optional leading icon, label, `Check` on the selected one; radio role with selected state; pressed tint `background`); tap = choose and close; no footer
- date picker (`DatePickerSheet`, §10): same sheet, calendar content
- confirmations and notices (§23): delete person / occasion / transaction, restore, unlink, backup conflict
- What's new, once after an update: title with the version beside it (`titleNote`, small and muted); rows = 6px `textMuted` dot on the start edge, title 15/500, `textMuted` description 12.5 under it; one primary button. Several versions at once: newest first, each under its label. Content in `src/content/changelog.ts`

Visual: `overlay` scrim (fades in); sheet anchored to the bottom and sliding up, `sheetSurface`, top corners `radius.xl`, its own upward shadow (`elevation.sheet`); decorative drag handle centered at the top (hidden from accessibility); header: title (start, optionally with a small muted note on its line) and a round close `X` at the end with an accessible label, optional subtitle under the whole row; body in one shared `Card` under the header (a paragraph-only body uses `message`, 16px inner padding; a picker's search sits above the card; a body that is already a card, like the add-person form or the import's receipt, sits on the sheet itself with `card={false}`, never a card in a card); footer: one filled primary (`destructive` tone fills it red), an outlined secondary, outlined extra choices each with an optional hint, and a plain cancel. One primary + cancel sit side by side (cancel at the row start); three or more actions stack. A failure shows above the footer and the sheet stays open. Bottom safe-area inset. Dismissal: close button, cancel, Android back, or tap on the scrim — all call the same close and discard unapplied changes. It is its own native root and sets the app direction itself.

Rules:

- appropriate Android mobile behavior
- clear title/hierarchy
- shared selectors/buttons
- no BottomNavigation inside
- natural dismissal behavior
- accessible focus and gestures

---

## 23. Confirmations and notices

Confirmations and notices use the shared `BottomSheet` (§22). There is no separate dialog
component.

Known use:

- delete confirmation
- restore / unlink / backup conflict

For destructive confirmations:

- clearly explain consequence
- cancel action
- destructive action
- destructive action uses the sheet's `destructive` primary tone (or a destructive extra choice
  when there are more than two choices)

Do not create a new modal visual pattern per feature.

---

## 24. Toast / Feedback

Use one shared feedback pattern.

Examples:

- تم حفظ المعاملة
- تم حفظ الشخص
- تم حفظ المناسبة

Rules:

- short
- clear
- localized
- non-blocking when appropriate
- same visual structure across features

---

## 25. Home Composition

Approved Home direction:

- app header with title `نُقْطَة`
- greeting such as `أهلاً بيك، أحمد`
- summary card
- received / paid / current difference
- primary CTA: `سجّل معاملة`
- secondary CTA: `ضيف شخص`
- simple 4-month received/paid chart
- recent transactions using canonical `TransactionRow`
- canonical BottomNavigation

Home is an approved baseline screen.

Do not redesign it during feature implementation unless a system-wide component change requires propagation.

---

## 26. Add Transaction Composition

Approved direction:

- title: `تسجيل معاملة` or approved final copy
- segmented control: `استلمت / دفعت`
- canonical `MoneyInput`
- grouped selectors:
  - person
  - occasion
  - date
- optional note
- primary save action
- top close action
- no duplicate bottom cancel button

No BottomNavigation.

This screen is an approved baseline screen.

The import's `تعديل الصف` sheet is the same form (`ReceiptForm`: amount, direction tab, washed card, date, note, save; Zaki, 2026-12-25) with two differences: the person is a typed name, who may not exist yet, and there is no occasion row. Build any later receipt form on it too.

The import's review (Zaki, 2026-12-25): the columns button is an icon at the header's end; FilterChips; then the rows in groups, each with a heading and count, a group with none not shown: `محتاجة تعديل` (each row with its reason), `موجودين عندك` with one choice for all of them at the heading's end (`هيتضاف عليهم`, the default, or `شخص جديد`), `أشخاص جداد`. A tick means the row will be added. A transaction already in the app (same person, type, amount and date) starts without one, with `المعاملة دي متسجلة عندك` in `warning`; a row the sheet gives no date is compared without one, and says `فيه معاملة بنفس المبلغ عندك`. Pinned footer: `هيتضاف` with the paid and received totals, then the button with the count.

The import's summary: above the table, three cards (`اتضاف`, `متخطي`, `فشل`), the word at the start in its colour, its number under it at the end; pressing one filters the table, pressing it again shows all.

---

## 27. Persons List

Visual reference: the `persons_list_canonical` export (light, Arabic).

Structure (top to bottom):

- AppHeader, root variant:
  - start: small circular `primary` icon badge (Lucide `Users`, `primaryText`) next to the title block — screen identity icon, not an avatar
  - title `الأشخاص` (screen title) with caption subtitle `سجل الحسابات والعلاقات المالية` below
  - end: compact primary `Button` with leading `UserPlus` icon: `ضيف شخص` (this IS the add-person action)
- SearchInput, name or relationship search, placeholder `ابحث بالاسم أو الصلة...`, with the filter action (`SlidersHorizontal`) at the end → Persons filter `BottomSheet` (§22): `tune` icon + title `تصفية الأشخاص`, close; section `حالة الرصيد` with a `SegmentedControl` `الكل` / `عليك` / `عنده` / `خالص` (status order positive, negative, settled; dots `paid` / `received` / `neutral` per §5 — approved 2026-12-03, spec 005 R1/R3); actions `تطبيق` (primary, `Check` icon) + `مسح الكل` (neutral). No transaction type / person / occasion / period fields.
- FilterChips row (§20): `الكل (n)` `عليك (n)` `عنده (n)` `خالص (n)` (status order, approved 2026-12-03, spec 005 R1); counts over all active persons from derived balances; synchronized with the sheet; shown only when the user has persons
- section header row: start `سجل الأشخاص` (caption, bold, secondary text); end `مرتبة أبجدياً` (caption, muted) — list order is alphabetical
- grouped PersonRows: one `surface` container, radius `lg`, subtle elevation, subtle dividers
- footnote under the list, centered caption, muted: `يتم احتساب الرصيد تلقائياً من واقع المعاملات المسجلة`
- canonical BottomNavigation
- spacing: screen gutter `space4`, vertical gap between blocks `space4`

Not in the export (use shared patterns, no new visual): loading, load error + retry, empty list, search no results (§43).

Rows show the relationship caption line (§16, DA4). With a balance filter or search that matches nobody, the no-results `EmptyState` offers one action that clears both. The BottomNavigation shows all five tabs; Transactions, Occasions and Settings are in the coming-soon state until built (§19, DA6). (Scope revision 2026-10-21: chips, filter action, relationship and caption line — deferred/rejected on 2026-10-20 — are now built.)

Keep it simple.

Do not add:

- profile avatars
- transaction counts
- extra analytics
- secondary metadata unless later approved

---

## 28. Person Details

Visual reference: the `person_details_canonical` export (light, Arabic).

Structure (top to bottom):

- AppHeader, detail variant:
  - start: circular back action (`surface`, subtle elevation; directional arrow, mirrored per language — points right in Arabic)
  - title: person name (screen title); caption subtitle below: `relationship • phone` with whichever are saved (phone always LTR digits), omitted when neither
  - end: circular icon actions `edit` (Lucide `Pencil`) → Edit Person, then `call` (Lucide `Phone`) only when a phone is saved → opens the device dialer with the number (localized error Toast if no dialer can open)
- canonical balance summary (§17)
- CTA to Add transaction: full-width primary `Button` with leading `Plus`, label `سجّل معاملة مع {first name}` — built in 005 (active persons only), opens Record with the person pre-selected
- transaction history:
  - section header row: start `سجل المعاملات المشتركة` (caption bold, `textPrimary`) followed by an informational badge with the count (`3 معاملات`); end `مرتبة حسب الأحدث` (caption, muted) — order is newest first
  - rows: canonical `TransactionRow` in one grouped surface (Transactions feature)
  - with no transactions: shared `EmptyState` in place of the rows (not in the export)
- notes card (only when the person has notes): one `surface` card, radius `lg`, padding `space4`, subtle elevation; header line = muted `NotebookText` icon + `ملاحظات التواصل` (caption bold); notes text below (secondary size, `textSecondary`, line breaks kept). This is the shared `NotesCard` (title prop), also used on Occasion Details (§33)
- delete action at the bottom of the screen, after the history: full-width shared `Button`, `destructive-outline` variant, label `حذف الشخص`; opens the shared delete-confirmation `BottomSheet` (§23). Not in the export — placement decided (Persons design decisions, 2026-10-20, DA7)

No BottomNavigation.

Built from the export since the scope revision 2026-10-21: call action (DA5), relationship in the subtitle (DA2), notes card (DA3). 005 adds the record-transaction CTA, real balance summary and transaction history.

---

## 29. Transactions List

Structure:

- AppHeader
- SearchInput
- filter action
- grouped canonical TransactionRows
- canonical BottomNavigation

Visual reference: the `transactions_list_canonical` export (light, Arabic). Detail
(filled 2026-12-06, spec 005):

- AppHeader root: circular `primary` icon badge (Lucide `ReceiptText`), title `المعاملات`, caption
  subtitle `سجل الاستلام والدفع`; end: compact primary `Button` with `Plus`: `سجّل معاملة` → Record
- SearchInput (`ابحث بالاسم أو المناسبة أو الملاحظة...`, matches person name, occasion title, note)
  with the filter action `تصفية` (`SlidersHorizontal`) at the end → §30
- FilterChips (direction): `الكل (n)` `استلمت (n)` `دفعت (n)`, dots `received` / `paid`; synchronized
  with the sheet; shown only when transactions exist
- section header row: start `جميع المعاملات` (caption bold), end `مرتبة حسب التاريخ` (caption muted);
  order `transaction_date` desc, then newest created first
- grouped TransactionRows (one surface, radius `lg`, subtle dividers); tap → Transaction Details
- empty: shared `EmptyState` `لا توجد معاملات بعد` with the record action; no results: `EmptyState`
  `لا توجد نتائج مطابقة` with one action `مسح البحث والفلاتر` (clears search and filters)

Not built (spec 005 P7): "this month" chip, relative dates, footer quote.

Do not add:

- hero marketing card
- duplicate financial summary
- alternate transaction-row style

---

## 30. Transaction Filter Bottom Sheet

Use:

- BottomSheet
- FormSelector
- SegmentedControl
- Button

No BottomNavigation.

Detail (spec 005): title `تصفية المعاملات` + close; `SegmentedControl` direction `الكل / استلمت /
دفعت` (section `نوع المعاملة`); `FormSelector` person (`الشخص`, default `كل الأشخاص`, active persons
only); `FormSelector` occasion (`المناسبة`, default `كل المناسبات`, active occasions only); actions
`تطبيق` (primary, `Check`) + `مسح الكل` (neutral). Draft state in the sheet, applied on
Apply; direction stays in sync with the chips both ways.

Do not create a separate form system for filters.

---

## 31. Transaction Details

Use approved detail layout.

Visual reference: the `transaction_details` export (light, Arabic). Structure:

- AppHeader detail: back action, title `تفاصيل المعاملة` (no share action — P7)
- amount card: `surface`, radius `lg`, subtle decorative circle in the direction tone (as §14);
  caption `المبلغ المسجل`, large amount (`formatAmount`) + smaller currency `ج.م`, direction badge
  (`استلمت` green / `دفعت` red)
- grouped info card (icon well + caption label + value per row, subtle dividers):
  - person (`User`): name; end link `الملف` + directional chevron → Person Details
  - occasion (`PartyPopper`): title, or `بدون مناسبة`
  - date (`Calendar`): `formatCalendarDate` (label `التاريخ`, not "registration date"; no relative date)
- note card only when a note exists (`NotebookPen` icon well, caption `ملاحظة`, text with line breaks)
- existing sync badge when the transaction is not synced yet
- pinned bottom actions:

Actions:

- primary: `تعديل المعاملة`
- destructive-outline: `حذف المعاملة` → shared delete `BottomSheet` (§23)

No BottomNavigation.

---

## 32. Add/Edit Person

Use:

- AppHeader
- shared input family
- shared Button

No BottomNavigation.

Keep the form minimal.

Visual reference: the `add_edit_person` export (add mode, light, Arabic).

Structure (top to bottom):

- AppHeader, form variant: start close action (`X`, non-directional); title `إضافة شخص`; nothing at the end; subtle bottom divider
- live hero `FormHero`, the one of Add/Edit Occasion (§34; Zaki, 2026-12-25): the name (faded `الاسم` while empty), under it `relationship • phone` on one line as on the person's page (faded `علاقتك بيه والموبايل` with neither; a country code alone is not a number), the `User` icon at the end, faded until the name has a letter, and the note last. Not in the add-person sheet inside a transaction
- grouped form surface (§10 Grouped form surface):
  - `الاسم بالكامل *` — leading `User` icon — placeholder `مثال: حسام السيد`
  - `رقم الموبايل (اختياري)` — leading `Phone` icon — placeholder `010XXXXXXXX`; the country's code stands beside the number and is not repeated in it, also when editing; a whole number typed or pasted with its code (`+966…`, `00966…`, `966…`) picks its country and leaves the number alone, and a country chosen by hand stays; phone digits keep left-to-right order while the field aligns to the start edge like the other fields
  - `الصلة (اختياري)` — leading `HeartHandshake` icon — placeholder `مثال: صديق، قريب، زميل عمل`; free text, max 50 (not in the export; same grouped-row style; approved 2026-10-21, DA2)
  - `ملاحظات (اختياري)` — leading `SquarePen` icon aligned to the first line — multiline (2 lines minimum, grows), regular weight — placeholder `العنوان أو تفاصيل إضافية...` (export's `صلة القرابة،` dropped: relationship has its own field); max 500 (DA3)
- no info note under the form (removed Dec 25, 2026)
- footer pinned to the bottom: full-width primary `Button` with leading `Check` icon: `حفظ الشخص`
- no separate cancel button (close lives in the header)

Edit mode (not exported): same layout, fields pre-filled, header title `تعديل بيانات الشخص` (approved Persons design decisions, 2026-10-20).

The export's notes field is built since the scope revision 2026-10-21 (DA3).

---

## 33. Occasions List

Root screen.

Use:

- AppHeader
- search/filter if approved
- occasion rows/cards from shared system
- canonical BottomNavigation

Visual reference: the `occasions_list` export (light, Arabic).

Structure (top to bottom):

- AppHeader, root variant: title `سجل المناسبات`; end compact primary `Button` `أضف مناسبة` with `Plus` → Add Occasion; no subtitle, no leading badge
- shared `SearchInput`, placeholder `بحث في المناسبات...`, clear action; no filter action (no filter approved for occasions); searches the title only
- `OccasionListHero` (Zaki, 2026-12-25), not while searching: the nearest occasion to come (`المناسبة الجاية`, today included), else the latest (`آخر مناسبة`), on the background of its own page's hero: label, name, `type • date`, the total in large digits, the count in words, the type icon. None when no occasion has a date
- under it the heading `المناسبات`, only when there are other occasions
- the other `OccasionRow`s (§16) in one grouped surface, newest date first, undated last
- centered muted footnote `توثيق النقطة والواجب لكل مناسبة اجتماعية` (only when occasions exist)
- canonical BottomNavigation with `المناسبات` active

States (§43): loading indicator; load error + retry; empty `EmptyState` + add action; no results `EmptyState` + clear search. Toasts `تم حفظ المناسبة` / `تم حذف المناسبة`.

Approved deviations from the export: type icons `Cake` (زفاف / فرح), `Gem` (خطوبة), `BookOpen` (كتب كتاب / عقد قران), `Baby` (سبوع / عقيقة, export smiley), `Gift` (عيد ميلاد, export clock), `CalendarHeart` (أخرى); dates always formatted (`12 يوليو 2025`), never relative (`الأسبوع الماضي`); the count is the real one.

### Occasion Details

Pushed from an `OccasionRow`; same pattern as Person Details (§28, `person_details_canonical`), without a balance.

- AppHeader, detail variant: back (mirrored); title = occasion title; subtitle `type • date` (date omitted when unset); end `Pencil` → Edit Occasion (hidden for an archived occasion)
- at the end of the transactions' title, here and on Person Details, the search and sort buttons (`SortButton`, Zaki, 2026-12-25): 32 boxes (a bit larger than the count badge), radius 10, a 16 icon, 8 apart, the last one on the cards' edge, each 44 to touch without covering the other. The open search field is 44 high
- section title `المعاملات المرتبطة` (caption bold) + shared `EmptyState` `لا توجد معاملات بعد` while there are none (always, until Transactions)
- shared `NotesCard` titled `ملاحظات`, only when notes exist
- delete at the bottom: full-width `destructive-outline` `Button` `حذف المناسبة` (hidden when archived) → shared `BottomSheet` `حذف المناسبة؟` (§23)
- states: loading; error + retry; not found + `العودة إلى المناسبات`

Not shown: Balance Summary, money totals, record-transaction action, BottomNavigation.

---

## 34. Add/Edit Occasion

Use:

- AppHeader
- shared input family
- shared selectors
- shared Button

No BottomNavigation.

Visual reference: the `add_edit_occasion_unified_inputs` export (add mode, light, Arabic). Layout = `FormScreen` (§10).

Structure (top to bottom):

- AppHeader, form variant: start close `X`; title `إضافة مناسبة` (edit: `تعديل المناسبة`); nothing at the end
- live hero `FormHero` (Zaki, 2026-12-25): full width right under the header, bottom corners 32, on the occasion card's background; the name (24 bold, at most two lines), under it `type • date`, the type's icon at the end. What is empty shows as a faded `اسم المناسبة` / `النوع والتاريخ` / `CalendarMark`, and with only a type or only a date that one alone. Its height fits a two-line name from the start, so the fields never move while typing. The note comes last in it as on the occasion's page (`HeroNote`: 12 with its icon, two lines, then `المزيد` / `أقل`), with no divider, and nothing while it is empty; a one-line note under a one-line name moves no field. An opened note scrolls the hero with the fields, and focusing a field closes it. Decorative: hidden from accessibility but for a long note, which can be opened; no input in it. It stays in view above the scrolling fields; from font scale 1.3, or where the screen has less than 600 left beside it, it scrolls with them
- grouped form surface:
  - `اسم المناسبة *` — grouped `TextInput`, leading `Cake` — placeholder `مثال: فرح أحمد ومنى`; max 100
  - `نوع المناسبة *` — `FormSelector`, leading `Tag` — placeholder `اختر نوع المناسبة`; opens the type picker (§22) with the six types and their icons
  - `تاريخ المناسبة (اختياري)` — `FormSelector`, leading `CalendarDays` — placeholder `اختر التاريخ`; opens the `DatePickerSheet`
  - `ملاحظات (اختياري)` — grouped multiline `TextInput`, leading `SquarePen` — placeholder `المكان أو قاعة الاحتفال، تفاصيل أخرى...`; max 500
- info note: `Info` + `يمكنك ربط أي معاملة نقدية بهذه المناسبة مباشرة أثناء التسجيل.`
- pinned footer: primary `Button` with `Check` `حفظ المناسبة`

Approved deviations from the export: the type starts unselected (placeholder; the export preselects `زفاف / فرح`), the date starts empty (the export shows `اليوم، 12 يوليو 2025`), the type label carries `*`. Edit mode: same layout, values pre-filled.

---

## 35. Settings

Settings should feel calm and scan-friendly.

Short enough to show whole, without scrolling, on a 360 × 800 dp phone at the normal text size (Zaki,
Dec 25). From top to bottom:

- the account, one full-width row of 76 under the header, on the background of the forms' hero: the
  Google photo (48, fading downward), the name on one line, and under it the last backup. No
  email, and no نُقْطة (that is the Account screen's). A tap opens the Account screen
- under the heading `التفضيلات`: المظهر, اللغة, استيراد من شيت
- under the heading `المساعدة`: عن نُقْطَة, شرح التطبيق, الدعم والمساعدة, سياسة الخصوصية
- حذف الحساب, alone and red, with no heading

Rules:

- the two headings are the occasions list's (13, `textSecondary`), 8 over the card; 16 between groups; rows of 50, and 56 for المظهر and اللغة
- subtle dividers
- no card-per-row
- no excessive helper copy
- the account row is information only, with no button: after a failed backup it says so in red, and the
  Account screen has the retry. Without Google it says how to link it
- the row's cloud goes by changes, not by time (Zaki, Dec 25): green while everything here is
  on Drive, however old the last backup is; amber with data that is not there yet, as in the Account
  screen's sync card; red after a failure
- canonical BottomNavigation

---

## 36. Account / Profile

Keep identity information in the upper content area.

Show:

- display name
- email
- sign-in method if useful

Look (Zaki, Dec 25):

- the header is the Person Details one: back, and a pen that edits the name only; the email comes from
  Google and is never edited
- the hero has the Google photo in the middle, the name and the email centred under it, in the greys of
  a settled person's card, over the faint نُقْطة wordmark, which ends above the name;
  the photo's lower half fades to nothing, so the wordmark shows through it
- under it one sync card, laid out as a transaction's card: a cloud, "Sync" over the last backup, and at
  the end the word "Synced" or the one button needed now (sync, try again, turn on, merge); the reason
  sits inside the card, red for a failure
- without a linked account there is no sync card

Bottom action area:

- restore, only when Drive has a backup to bring back
- sign out
- two buttons share a row and a single one takes the full width; they stack at large font sizes
- a message sits right above the button that fixes it
- delete account

Rules:

- actions stay at the bottom
- sign out uses neutral/secondary treatment
- delete account uses destructive treatment
- no BottomNavigation

---

## 37. Welcome / Authentication Entry

Keep branding/content in the upper area:

- app identity
- app name
- short explanation

Bottom action area:

- continue with Google
- sign in with email
- create account link/action

Rules:

- Google may be primary convenience action
- email is fully supported, not secondary in product capability
- actions grouped at the bottom
- no feature cards
- no marketing panels
- no multi-step onboarding
- no BottomNavigation

---

## 38. Sign In

Use:

- title
- email input
- password input
- forgot-password action
- primary sign-in button
- Google sign-in alternative
- create-account link

Use the shared input and button system.

No separate auth-card visual language.

---

## 39. Create Account

Use:

- display name
- email
- password
- confirm password
- primary create-account button
- Google sign-in alternative
- sign-in link

After successful email/password signup:

- show a calm inline `check your email` state
- support resend verification action
- do not invent a large separate success screen unless later approved

---

## 40. Forgot Password

Use:

- title
- short explanation
- email input
- primary send action

After successful request:

- show concise inline success feedback
- do not create a large standalone success card

---

## 41. Reset Password

Use:

- new password
- confirm password
- primary update action

Deep-link return should land in a clear single-purpose reset flow.

Use the shared input/button system.

---

## 42. Authentication Callback State

Callback handling is primarily a routing/state concern.

Do not create a visually unique callback page unless necessary.

Use:

- loading state
- concise error feedback if needed

Then route to:

- authenticated app after verification
- reset-password flow for recovery

---

## 43. Shared States

Canonical reusable states:

### Empty

- one shared EmptyState component

### Search no results

- shared pattern
- concise message
- optional clear/reset action

### Loading

Prefer:

- skeletons
- inline activity

Avoid full-screen spinner for ordinary small operations.

### Save error

- preserve entered data
- clear localized error
- retry when appropriate

### Session check

One shared view for the app-open session check, used by every route group:

- in flight: centered activity indicator (the auth-loading state)
- could not complete: one short localized message (body text, centered) and one shared `Button`
  to retry

Existing tokens and components only — no new visual pattern, no illustration, no automatic retry.

### Delete confirmation

- shared `BottomSheet` (§23)
- cancel
- destructive confirm

### Success

- shared Toast / feedback pattern

### Sync state (004 Offline-First)

**No Stitch export exists for any sync state. Layout derived from existing tokens and components;
approved by the user (004 T040), including the `warning` badge tone.**
Copy and states: `specs/004-offline-first/contracts/ui-states.md` (`sync` namespace).

`SyncStatusBar` (shared DS component, one instance, under the tabs header):

> **Note (2026-12-09, spec 010-settings-screen, applies when 010 ships):** the sync state moves to
> the Settings screen only, as a row under the header styled like the other Settings rows, and it
> is shown when synced too. The strip below no longer appears on Home, Persons, Transactions or
> Occasions. Icons, copy and tap targets are unchanged. See `specs/010-settings-screen/spec.md`
> FR-004–FR-004e.

- full-width strip between the header and the screen content; `surfaceSubtle` background, padding
  `space2` vertical / `space4` horizontal, no radius, no shadow
- hidden when synced (no "all synced" message)
- start-aligned (RTL: right): Lucide icon (16, non-directional) + one caption line (caption,
  `textSecondary`, up to 2 lines); end: direction-aware chevron only when the state has an action
- icons: offline_pending `CloudOff`, waiting `Clock`, syncing `RefreshCw` (static, no spin),
  attention `AlertTriangle` in `warning`, sign_in_required `LogIn`, deletion_pending `Clock`,
  account_deleted `CloudOff`
- whole strip one pressable target (min height 44) when it has an action; tap targets:
  pending → `status.foregroundOnlyInfo` in the shared `BottomSheet` (one OK button);
  attention → Needs Attention; sign_in_required → `signInRequiredHelp` sheet with "Sign in";
  deletion_pending → Retry; account_deleted → keep/remove sheet
- `accessibilityLiveRegion="polite"`, accessibility label = visible text

Record markers (`marker.pending`, `marker.blocked`):

- shared `Badge`, 4px radius. Pending = tone `neutral`. Blocked = **new tone `warning`** (existing
  `warning` color token; text `warning`, surface the token at low alpha) — decision: a `paid`
  (negative/red) badge would read as a financial status, so it is not reused
- `PersonRow`: the end side already holds the balance badge, so the marker sits in the start
  column under the name/caption line (gap `space1`)
- `OccasionRow`: same position (start column, under the caption); the end count badge is unchanged
- Person / Occasion Details: the marker sits directly under the title in the header block
- synced records show no marker; the row layout is otherwise unchanged

Needs Attention screen (`(app)/sync-issues.tsx`):

- `AppHeader` with back + title; grouped list surface, one card per blocked record
- card: record name/title (body strong) · reason copy (caption, `textSecondary`) · actions as
  shared `Button`s in one row (secondary; Discard = destructive variant, always via the shared
  `BottomSheet` destructive confirmation)
- conflict (edit): a two-column field list "Your change" / "Saved version", one row per field;
  fields you changed in body strong with a `warning` start border; `conflict.keepMineHint` caption
  under it
- Keep mine / Use saved failure offline → inline `errors.needsConnection` under the card's
  actions (same pattern as Save error)
- empty list → shared `EmptyState`

Sign-out with unsynchronized changes (D2) and deletion keep/remove: shared `BottomSheet` only;
3–4 actions stacked vertically, full width, destructive last; no new overlay layout.

---

## 44. Dark Mode

Dark mode changes semantic tokens only.

Do not redesign layouts.

Reference samples should include at least:

- Home
- Add Transaction
- Settings

Preserve:

- readable hierarchy
- received green
- paid red
- neutral surfaces
- accessible contrast
- subtle elevation

Do not surround every dark card with a bright border.

---

## 45. RTL Rules

RTL is mandatory.

Requirements:

- screen layout follows locale direction
- text alignment follows semantic context
- back/navigation icons mirror correctly
- chevrons mirror when directional
- non-directional icons do not mirror
- segmented controls preserve correct logical meaning
- financial sign/meaning must not depend on left/right position alone

Test Arabic screens first.

---

## 46. Localization

User-facing strings must not be hardcoded inside screens.

Use translation keys.

Arabic copy should be:

- natural
- concise
- friendly
- not overly formal
- not accounting-heavy

Examples:

Prefer:

- `ليك فلوس`
- `عليك فلوس`
- `خالص`

Avoid unnecessarily formal accounting terminology.

---

## 47. Currency Presentation

Arabic UI currency:

- `ج.م`

Amount presentation should visually prioritize the number.

Currency is smaller than the amount and always takes the amount's colour, on every screen and in both themes. It is never muted (owner, 2026-12-12).

Formatting must be locale-aware.

Do not hardcode raw formatting logic inside screens.

---

## 48. Motion

Motion should reinforce spatial understanding.

Principles:

- immediate feedback
- short, purposeful transitions
- interruptible interactions where appropriate
- spring motion only where it improves natural feel
- avoid decorative animation overload

Support reduced-motion preferences where available.

---

## 49. Haptics

Use sparingly.

Good candidates:

- successful save
- destructive confirmation
- segmented-control selection
- important completed action

Do not use haptics on every tap.

---

## 50. Accessibility

Requirements:

- accessible labels for interactive controls
- adequate touch target sizes
- readable contrast
- correct focus order
- keyboard-safe forms
- clear validation feedback
- status meaning must not depend on color only
- support dynamic text reasonably where practical
- preserve usability in RTL and LTR

---

## 51. Mobile Frame Rules

Approved screens are mobile Android frames.

Do not design or implement:

- desktop layouts
- tablet presentation canvases
- web-style sidebars

Content should scroll naturally inside the mobile viewport.

---

## 52. Implementation Mapping

Expected shared React Native component mapping:

```text
src/design-system/
├── tokens/
├── theme/
└── components/
    ├── Button/
    ├── Badge/
    ├── TextInput/
    ├── SearchInput/
    ├── MoneyInput/
    ├── FormSelector/
    ├── SegmentedControl/
    ├── TransactionRow/
    ├── PersonRow/
    ├── AppHeader/
    ├── BottomNavigation/
    ├── BottomSheet/
    ├── EmptyState/
    └── Toast/
```

Feature screens must compose these components rather than recreate their styles locally.

---

## 53. Anti-Patterns

Do not:

- create duplicate component styles
- invent new input families
- add visible borders to every surface
- make all badges pills
- use different transaction-row layouts per screen
- use different icon families
- hardcode Arabic copy in screens
- use arbitrary spacing/radius/color values
- show BottomNavigation on detail/form/auth screens
- use avatars/initials everywhere without product value
- turn Settings into a dense enterprise control panel
- turn Auth into a separate visual product
- overuse floating cards
- repeat the same amount multiple times in the same summary
- introduce screen-specific one-off primitives when a shared component exists

---

## 54. Final Design Review Checklist

Before a screen is considered complete, verify:

- shared components reused
- no duplicate visual pattern introduced
- design tokens used
- no arbitrary values
- input family consistent
- badge radius is 4px
- row patterns consistent
- BottomNavigation used only where allowed
- Arabic copy localized
- RTL behavior correct
- dark mode token-safe
- accessible labels/focus/touch targets considered
- loading/error/empty states accounted for
- destructive actions use shared destructive treatment

If a screen feels like it belongs to a different app, simplify it until it matches the approved Nuqta visual system.
