# Contract: Persons screens, shared components, copy

Visual sources, in order (DESIGN.md §2): typed tokens / Component Showcase → `files/design/DESIGN.md`
(§10 grouped form surface, §16, §17, §19, §20, §27, §28, §32, updated 2026-10-20 from the exports) →
Stitch exports `files/design/exports/{persons_list_canonical,person_details_canonical,add_edit_person,filter_bottom_sheet_canonical}/`.
Every value comes from `src/design-system/tokens.ts`; export Tailwind values are mapped to the nearest
token, never copied as raw numbers. **DA#** references are the design decisions approved
2026-10-20 and **revised 2026-10-21** (spec.md §Clarifications, Session 2026-10-21) — DA1–DA6 now
build the exported elements; DA7 unchanged.

## Routes (Expo Router)

| Route file                            | Screen                                                                                       | BottomNavigation |
| ------------------------------------- | -------------------------------------------------------------------------------------------- | ---------------- |
| `src/app/(app)/(tabs)/_layout.tsx`    | Tabs layout; tab bar = shared `BottomNavigation`                                             | —                |
| `src/app/(app)/(tabs)/index.tsx`      | Existing signed-in placeholder (moved from `(app)/index.tsx`, content unchanged) as Home tab | yes              |
| `src/app/(app)/(tabs)/persons.tsx`    | Persons List (§27)                                                                           | yes              |
| `src/app/(app)/person/new.tsx`        | Add Person (§32)                                                                             | no               |
| `src/app/(app)/person/[id]/index.tsx` | Person Details (§28)                                                                         | no               |
| `src/app/(app)/person/[id]/edit.tsx`  | Edit Person (§32)                                                                            | no               |

Add and Edit render the same `PersonForm` (`src/features/persons/PersonForm.tsx`).
Tabs shown: all five (DA6 revised). Routes exist for Home + Persons only; Transactions, Occasions,
Settings are `comingSoon` tabs built by the tab bar (no route file, no screen): `textDisabled`,
`accessibilityState.disabled`, hint `common:nav.comingSoon`, tap → shared `Toast`
`common:nav.comingSoonToast` above the bar for 3 s.

## Screens

### Persons List — export `persons_list_canonical`

Top to bottom, gutter `space4`, block gap `space4`:

1. `AppHeader` root variant — start: circular `primary` icon badge (`Users`) + title `الأشخاص`
   (title) + caption subtitle `سجل الحسابات والعلاقات المالية`; end: compact primary `Button`
   with `UserPlus` icon, `ضيف شخص` → `/person/new`. *Superseded by 010 (owner 2026-12-10): the
   header is the title only; the add is the screen's FAB (`010-settings-screen/contracts/settings-ui.md` §5b).*
2. `SearchInput` — name or relationship search, placeholder `ابحث بالاسم أو الصلة...`; filter
   action (`SlidersHorizontal`, label `persons:filter.open`) at the end → Persons filter sheet.
3. `FilterChips` — `الكل (n)` / `عنده (n)` / `عليك (n)` / `خالص (n)` (`persons:filter.all` +
   `common:balance.row.*`, count via `persons:filter.chip`); counts from `countByStatus` over all
   active persons; selected = current filter. Shown only when the user has persons.
4. Section header row — start `سجل الأشخاص` (caption bold, `textSecondary`); end `مرتبة أبجدياً`
   (caption, `textMuted`).
5. One grouped surface (`surface`, radius `lg`, subtle elevation, dividers) of `PersonRow`s, each
   with `caption` = relationship (omitted when none).
6. Footnote, centered caption `textMuted`: `يتم احتساب الرصيد تلقائياً من واقع المعاملات المسجلة`.
7. `BottomNavigation` (Persons active, three coming-soon tabs).

Persons filter sheet — shared `BottomSheet` (export `filter_bottom_sheet_canonical`, Persons
content only): icon `SlidersHorizontal` + title `persons:filter.title` (`تصفية الأشخاص`), close
(`persons:filter.close`); section label `persons:filter.balanceStatus` (`حالة الرصيد`) +
`SegmentedControl` (`الكل` / `عنده` / `عليك` / `خالص`; status dot `received` / `paid` /
`neutral` on the last three, none on `الكل`); actions: primary `Button` `Check` `persons:filter.apply` (`تطبيق`) →
commit + close, `neutral` `Button` `persons:filter.clear` (`مسح الكل`) → draft = `all`. Opens with
the current filter; dismissal discards the draft.

> **Superseded 2026-12-03 by `specs/005-transactions/spec.md` FR-030 (Q1, R1, R3)** for items 3
> and the filter sheet above: chips and segments read `الكل` / `عليك` / `عنده` / `خالص` (status
> order positive, negative, settled; `common:balance.row.*` values swapped) and the status dots are
> `paid` / `received` / `neutral`. Layout, keys and behavior otherwise unchanged.

States (not in export → shared patterns, §43): loading = inline indicator in place of the grouped
surface; load error = message + retry `Button`; empty = `EmptyState` with add action (chips,
section header and footnote hidden); no results (search and/or filter) = `EmptyState` no-results
content + one action `persons:noResults.action` that clears search and filter.

### Person Details — export `person_details_canonical`

1. `AppHeader` detail variant — start: circular back action (mirrored arrow); title = person name;
   caption subtitle = `relationship • phone` from the saved parts (phone LTR digits), omitted when
   neither; end: circular `Pencil` icon action → `/person/[id]/edit`, then circular `Phone` icon
   action (`persons:details.call`) only when a phone is saved → `callPerson`; failure → error
   `Toast` `persons:details.callFailed` for 3 s.
2. `BalanceSummary` (§17).
3. _(Record-transaction CTA — added by the Transactions feature; not rendered.)_
4. History section: header row start `سجل المعاملات المشتركة` (caption bold, `textPrimary`).
   With no transactions (always, in this feature): shared `EmptyState` ("no transactions yet")
   below the header. The count badge (`3 معاملات`), the `مرتبة حسب الأحدث` caption and the
   `TransactionRow` list ship with the Transactions feature, when there is something to count/sort.
5. Notes card (DA3) — only when notes are saved, after the history: `FormGroup` surface with one
   padded child: muted `NotebookText` icon + `persons:details.notesTitle` (`ملاحظات التواصل`,
   caption bold), then the notes (secondary size, `textSecondary`, line breaks kept).
6. Delete action (DA7) — at the bottom of the screen after the notes: full-width shared `Button`,
   `destructive-outline`, label `حذف الشخص` (`persons:details.delete`) → shared confirmation
   `Dialog`. Not in the export.

Still not built: record-transaction CTA (Transactions feature).
Loading / error / `not_found`: shared patterns; `not_found` → localized message, back to list.

### Add/Edit Person — export `add_edit_person` (add mode only)

1. `AppHeader` form variant — start: close (`X`); title `إضافة شخص جديد` (edit mode, not exported:
   `تعديل بيانات الشخص`, approved); end: muted caption `دفتر الأشخاص`; subtle bottom divider.
2. Identity header — centered `surfaceSubtle` circle with `User` icon (decorative,
   `accessibilityElementsHidden`), caption `بيانات الشخص للتواصل والمتابعة`.
3. Grouped form surface (§10):
   - `الاسم بالكامل *`, leading `User`, placeholder `مثال: حسام السيد`
   - `رقم الموبايل (اختياري)`, leading `Phone`, placeholder `010XXXXXXXX`, `phone-pad` keyboard,
     digits kept LTR, field aligned to the start edge like the name field
   - `الصلة (اختياري)` (`persons:form.relationship`), leading `HeartHandshake`, placeholder
     `مثال: صديق، قريب، زميل عمل` — not in the export, same grouped row (DA2)
   - `ملاحظات (اختياري)` (`persons:form.notes`), leading `SquarePen` at the first line, multiline
     (min 2 lines), regular weight, placeholder `العنوان أو تفاصيل إضافية...` (DA3)
   - inline field errors inside each row
4. Info note — `Info` icon + caption `سيظهر رصيد الشخص تلقائياً فور تسجيل أول معاملة متبادلة.`
5. Footer pinned to bottom (above keyboard): full-width primary `Button`, `Check` icon,
   `حفظ الشخص`, loading/disabled while pending. Save error shown above the footer; values kept.

### Delete confirmation

Existing `Dialog`: title, body (person leaves the list; existing records are kept; cannot be
undone), Cancel, destructive confirm with loading. Not in exports — shared pattern (§23).

## Shared components

| Component                     | Status                                 | Notes                                                                                                                                                                                                                                                                                    |
| ----------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Dialog`, `Toast`             | existing, reused                       | —                                                                                                                                                                                                                                                                                        |
| `Button`                      | existing, **extended** (approved)      | has no icon or size prop today; add optional leading `icon` (`UserPlus`, `Check`, later `Plus`) and `size: 'compact'` for the header add action (export `h-9`); defaults unchanged for auth screens                                                                                      |
| `AppHeader`                   | existing, **extended** (approved)      | add optional props for the three exported variants: `subtitle`, `leadingIcon` (root badge), `trailing` action slot (header button / icon actions), `trailingCaption` (form context caption); circular back/icon actions per export. Existing auth usage (title + back/close) unchanged   |
| `TextInput`                   | existing, **extended** (approved)      | optional LTR-digit prop (approved), plus `grouped` presentation and optional `leadingIcon` for the §10 grouped form surface; default presentation unchanged for auth screens                                                                                                             |
| `FormGroup`                   | **new**                                | the grouped form surface container (§10): one `surface`, radius `lg`, subtle elevation, dividers between children                                                                                                                                                                        |
| `BottomNavigation`            | **new** (§19), **extended 2026-10-21** | Lucide `Home`, `Users`, `ReceiptText`, `PartyPopper`, `Settings`; active = bold label + stronger icon + `textPrimary`, inactive `textMuted`; top hairline divider; all five tabs in canonical order; optional per-tab `comingSoon` → `textDisabled`, disabled state + hint (DA6 revised) |
| `SearchInput`                 | **new** (§20), **extended 2026-10-21** | `surface`, radius `md`, subtle elevation, search icon at start, clear action when non-empty; optional `onFilterPress` + `filterAccessibilityLabel` → `SlidersHorizontal` action at the end (DA1)                                                                                         |
| `FilterChips`                 | **new 2026-10-21** (§20)               | wrapping row of pill chips (export scrolls; RTL-safe wrap instead); `options: { value, label }[]`, `selected`, `onSelect`; selected `primary`/`primaryText`, else `surface` + subtle elevation + `textSecondary`; `accessibilityState.selected`                                          |
| `SegmentedControl`            | **new 2026-10-21** (§13)               | `surfaceSubtle` track radius `md`; equal segments; selected `surface` + elevation + bold `textPrimary`; optional status dot per option; `accessibilityRole="radio"`-style selected state                                                                                                 |
| `BottomSheet`                 | **new 2026-10-21** (§22)               | `Modal` slide; scrim `overlay` (press = close); `surfaceElevated`, top radius `xl`; decorative handle; header icon + title + circular close; children; `direction: i18n.dir()`; bottom safe-area                                                                                         |
| `EmptyState`                  | **new** (§21)                          | title, optional body, optional action; content-only variation                                                                                                                                                                                                                            |
| `Badge`                       | **new** (§12)                          | radius 4px; tones received / paid / neutral / informational                                                                                                                                                                                                                              |
| `PersonRow`                   | **new** (§16), **extended 2026-10-21** | start: name (one line) + optional `caption` line (caption, `textMuted`, one line); end stacked: amount (number only, tabular digits, status color, zero `textMuted`) over `Badge`                                                                                                        |
| `TextInput` grouped multiline | **extended 2026-10-21**                | when `multiline`: icon aligned to the first line, min 2 lines, top-aligned text, regular weight (notes field)                                                                                                                                                                            |
| `BalanceSummary`              | **new** (§17)                          | start-edge `صافي الحساب` label; centered large amount + smaller muted currency on one baseline; centered `Badge`; padding `space5`, radius `lg`, subtle elevation; no decorative blob                                                                                                    |

Not built here: `TransactionRow` (Transactions feature), `MoneyInput`, `FormSelector`. `NotesInput`
is the grouped `TextInput` with `multiline` (DESIGN.md §10: a variant, not a separate component).

## Token mapping notes (export → tokens)

| Export                                  | Token used                                                                  | Note                                                                    |
| --------------------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `bg-[#f8fafc]` page                     | `background`                                                                | equal                                                                   |
| `bg-white` surfaces                     | `surface`                                                                   | equal                                                                   |
| `rounded-2xl` grouped/cards             | `radius.lg` (16)                                                            | equal                                                                   |
| `rounded-xl` search, buttons            | `radius.md` (12)                                                            | equal                                                                   |
| `badge-radius`                          | `radius.badge` (4)                                                          | locked                                                                  |
| `p-4` / `p-5` / `space-y-4`             | `space4` / `space5` / `space4`                                              | equal                                                                   |
| `elevation-1` (0 2 8, 4%)               | `elevation.elevation1`                                                      | token is stronger; token wins (§2) — flagged                            |
| `text-emerald-600/700`, `bg-emerald-50` | `received`, `receivedSurface`                                               |                                                                         |
| `text-red-600/700`, `bg-red-50`         | `paid`, `paidSurface`                                                       |                                                                         |
| `text-slate-400` zero amount            | `textMuted`                                                                 |                                                                         |
| `bg-slate-900` primary                  | `primary`                                                                   |                                                                         |
| `font-mono` amounts                     | `fontVariant: ['tabular-nums']`                                             | no mono family in tokens                                                |
| Cairo font                              | `fontFamily` (`Tajawal`, DESIGN.md §8, changed 2026-10-21 from `Noto Sans`) | token wins; font change is a global design-system decision, not Persons |
| Material Symbols                        | Lucide equivalents                                                          | one icon family (§9)                                                    |

## Direction and accessibility

- Layout direction follows the app language via `i18n.dir()`; back arrow mirrors; search, sliders,
  trash, pencil, phone, user, notes icons do not. `BottomSheet` sets `i18n.dir()` itself (Modal).
- Names render in their natural script direction; phone digits always LTR.
- Every pressable has an accessible label (icon-only header actions included); `PersonRow` label
  reads name + amount + status text; identity-header icon hidden from accessibility.
- Touch targets ≥ 44px: the export's 36px circular header actions and compact header button keep
  their visual size but get a 44px hit area (`hitSlop`); status never by color alone.

## Copy — namespaces

- `common`: `nav.home`, `nav.persons`, `nav.transactions`, `nav.occasions`, `nav.settings`,
  `nav.comingSoon`, `nav.comingSoonToast`; `currency.EGP`; `balance.summaryTitle`;
  `balance.row.*`; `balance.summary.*`.
- `persons`: list (`title`, `subtitle`, `add`, `searchPlaceholder`, `searchClear`, `sectionTitle`,
  `sortedAlphabetically`, `balanceFootnote`, `empty.*`, `noResults.*`, `loadFailed`, `retry`);
  filter (`filter.open`, `filter.title`, `filter.close`, `filter.balanceStatus`, `filter.all`,
  `filter.chip`, `filter.apply`, `filter.clear`); details (`back`, `edit`, `call`, `callFailed`,
  `notesTitle`, `delete`, `history.title`, `history.empty.*`); form (`addTitle`, `editTitle`,
  `context`, `identityCaption`, `name`, `namePlaceholder`, `phone`, `phonePlaceholder`,
  `relationship`, `relationshipPlaceholder`, `notes`, `notesPlaceholder`, `balanceNote`, `save`,
  `close`, validation keys incl. `relationshipTooLong`, `notesTooLong`); dialog (`delete.*`);
  toasts (`saved`, `deleted`); errors (`network`, `generic`, `notFound`).
- Arabic strings exactly as in the exports where shown; English equivalents written to match.
