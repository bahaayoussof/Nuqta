# Contract: Occasions screens and shared components

Visual sources: Stitch `specs/design/exports/occasions_list/`,
`specs/design/exports/add_edit_occasion_unified_inputs/`; layout pattern for Details:
`person_details_canonical` + `src/app/(app)/person/[id]/index.tsx` (Q3). Export values map to typed
tokens (`src/design-system/tokens.ts`), which win (font Tajawal for Arabic — DESIGN.md §8; shadows;
radii). Semantic tokens only, light/dark/system. Arabic RTL first; English LTR via `i18n.dir()`.

## Shared components

| Component                                                                                            | Status                                       | Used for                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `AppHeader` (root / detail / form variants), `HeaderIconAction`                                      | reuse, unchanged                             | all screens                                                                                                       |
| `Button` (primary, neutral, secondary, `destructive-outline`, `icon`, `compact`)                     | reuse                                        | add, save, retry, delete, sheet actions                                                                           |
| `SearchInput` (no `onFilterPress` → no filter icon)                                                  | reuse                                        | list search                                                                                                       |
| `FormGroup`, `TextInput` (`grouped`, `leadingIcon`, `multiline`)                                     | reuse                                        | form surface, title, notes                                                                                        |
| `EmptyState`, `Dialog` (+ `errorText`), `Toast`, `Badge` (`info`), `BottomSheet`, `BottomNavigation` | reuse                                        | states, delete, feedback, count, pickers, tabs                                                                    |
| `OccasionRow`                                                                                        | **new** (R7)                                 | list rows                                                                                                         |
| `FormSelector`                                                                                       | **new** (R6, DESIGN.md §10)                  | type + date fields; reused by Transactions                                                                        |
| `OptionList`                                                                                         | **new** (R6)                                 | type picker content inside `BottomSheet`                                                                          |
| `DatePickerSheet`                                                                                    | **new** (R5, B1 = A approved)                | date picker; reused by Transactions                                                                               |
| `NotesCard`, `FormScreen`                                                                            | **new by extraction** (R15, B2 = A approved) | notes card on Person + Occasion Details; Add/Edit layout of Person + Occasion forms (Persons rendering unchanged) |

No Occasions-specific variant of any existing component; every new component takes icons and
copy as props (no feature imports in `src/design-system/`).

## Occasions List — `src/app/(app)/(tabs)/occasions.tsx` (spec US2, FR-008–FR-014)

| Region         | Content                                                                                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header         | `AppHeader` root: title `سجل المناسبات`; trailing compact primary `Button` `أضف مناسبة` with `Plus` icon (export) — no subtitle, no leading badge (the export has none). *Superseded by 010 (owner 2026-12-10): title only; the add is the screen's FAB (`010-settings-screen/contracts/settings-ui.md` §5b).* |
| Search         | `SearchInput`, placeholder `بحث في المناسبات...`, clear action, **no** filter action                                                                                    |
| Section header | start: `إجمالي المناسبات (n)` (all active); end: `مرتبة حسب الأحدث` — only when rows exist                                                                              |
| Rows           | `FormGroup` of `OccasionRow`: type icon well · title · `type • date` · count badge · chevron → Details                                                                  |
| Footnote       | centered caption `توثيق النقطة والواجب لكل مناسبة اجتماعية` — only when rows exist                                                                                      |
| Tabs           | `BottomNavigation` with `المناسبات` selected; Transactions + Settings still coming-soon                                                                                 |
| Toasts         | `تم حفظ المناسبة` after save, `تم حذف المناسبة` after archive (`useMutationToast`)                                                                                      |

States (DESIGN.md §43): loading = inline `ActivityIndicator`; load error = message + `إعادة المحاولة`
(no auto-retry); empty = `EmptyState` + add action; no results = `EmptyState` + clear-search action.

## Add / Edit Occasion — `occasion/new.tsx`, `occasion/[id]/edit.tsx` (US1, US4, FR-015–FR-019)

| Region        | Content                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header        | `AppHeader` form: close `X`; title `إضافة مناسبة جديدة` / edit `تعديل المناسبة`; trailing caption `دفتر المناسبات`                                                                                                                                                                                                                                                                                                                                    |
| Identity      | circular `surfaceSubtle` well with `Cake` (export); caption `توثيق مناسبة لجمع وحصر معاملات النقطة` (decorative, hidden from a11y)                                                                                                                                                                                                                                                                                                                    |
| Group         | 1 `TextInput` grouped `اسم المناسبة *`, icon `Cake`, placeholder `مثال: فرح أحمد ومنى` · 2 `FormSelector` `نوع المناسبة *`, icon `Tag`, placeholder `اختر نوع المناسبة`, value = localized type · 3 `FormSelector` `تاريخ المناسبة (اختياري)`, icon `CalendarDays`, placeholder `اختر التاريخ`, value = formatted date · 4 `TextInput` grouped multiline `ملاحظات (اختياري)`, icon `SquarePen`, placeholder `المكان أو قاعة الاحتفال، تفاصيل أخرى...` |
| Info note     | `Info` + `يمكنك ربط أي معاملة نقدية بهذه المناسبة مباشرة أثناء التسجيل.`                                                                                                                                                                                                                                                                                                                                                                              |
| Footer        | pinned full-width primary `Button` `حفظ المناسبة` with `Check`, above the keyboard; save error text above it                                                                                                                                                                                                                                                                                                                                          |
| Selector rows | `FormSelector` export variant (approved 2026-10-25, DESIGN.md §10): rounded icon well at the start, label stacked over value/placeholder (+ error), chevron at the end. Title and notes stay grouped `TextInput` rows (label above, inline icon)                                                                                                                                                                                                      |
| Type sheet    | `BottomSheet` title `نوع المناسبة` (icon `Tag`), `OptionList` of the six types (icon + label, `Check` on selected); tap = choose + close                                                                                                                                                                                                                                                                                                              |
| Date sheet    | `DatePickerSheet` title `تاريخ المناسبة` (icon `CalendarDays`); tap day = choose + close; `مسح التاريخ` when a date is set                                                                                                                                                                                                                                                                                                                            |

Validation errors show under the field inside its row (title, type, notes). Edit pre-fills all
values. Close discards. A `not_found` on edit load/save shows `errors.notFound` + `العودة إلى
المناسبات`.

## Occasion Details — `occasion/[id]/index.tsx` (US3, US5, FR-020–FR-022)

| Region              | Content                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Header              | `AppHeader` detail: back (mirrored), title = occasion title, subtitle `type • date` (date omitted when unset), trailing `HeaderIconAction` `Pencil` (hidden when archived)      |
| Linked transactions | section title `المعاملات المرتبطة`; `EmptyState` `لا توجد معاملات بعد` / `ستظهر هنا المعاملات المسجلة في هذه المناسبة.` (always, until Transactions)                            |
| Notes               | `NotesCard` titled `ملاحظات` only when notes exist                                                                                                                              |
| Delete              | bottom full-width `destructive-outline` `حذف المناسبة` (hidden when archived) → `Dialog`                                                                                        |
| Dialog              | title `حذف المناسبة؟`; body `ستختفي هذه المناسبة من القائمة، وتبقى سجلاتها الحالية محفوظة. لا يمكن التراجع عن هذا الإجراء.`; `إلغاء` / destructive `حذف`; failure → `errorText` |
| Not shown           | Balance Summary, money totals, "Add transaction", BottomNavigation                                                                                                              |

States: loading indicator; error + retry; `not_found` → message + `العودة إلى المناسبات`.

## Accessibility and RTL

- Back/chevrons mirror with `i18n.dir()`; type icons, `X`, `Tag`, `CalendarDays`, `Pencil`, `Info`
  never mirror.
- `OccasionRow` label = `title, type, date, count`. `FormSelector` = button with label + current
  value or "not selected" + hint `اضغط للاختيار`. `OptionList` rows = radio + selected.
  Calendar days = full localized date label + selected/today state; month nav buttons labelled.
- Touch targets ≥ 44 dp; dates in Latin digits; titles/notes keep their own script direction.

## Copy (ar / en) — export text verbatim; **agent-written** items need approval

| Key (`occasions` ns)                                                                                         | ar                                                                                             | en                                                       | Source                                                 |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| `title`                                                                                                      | سجل المناسبات                                                                                  | Occasions                                                | export / agent (en)                                    |
| `add`                                                                                                        | أضف مناسبة                                                                                     | Add occasion                                             | export                                                 |
| `searchPlaceholder`                                                                                          | بحث في المناسبات...                                                                            | Search occasions…                                        | export                                                 |
| `total`                                                                                                      | إجمالي المناسبات ({{count}})                                                                   | Total occasions ({{count}})                              | export                                                 |
| `sortedNewest`                                                                                               | مرتبة حسب الأحدث                                                                               | Newest first                                             | export                                                 |
| `footnote`                                                                                                   | توثيق النقطة والواجب لكل مناسبة اجتماعية                                                       | A record of gifts and duties for every social occasion   | export / agent (en)                                    |
| `row.transactions_zero/one/two/few/many/other`                                                               | لا معاملات / معاملة واحدة / معاملتان / {{count}} معاملات / {{count}} معاملة / {{count}} معاملة | No transactions / 1 transaction / {{count}} transactions | export (one, few) / **agent** (zero, two, many, other) |
| `types.*`                                                                                                    | (R3 table)                                                                                     | (R3 table)                                               | product.md + exports / **agent (en)**                  |
| `empty.title/body/action`                                                                                    | لا توجد مناسبات بعد / أضف أول مناسبة لتجمع معاملاتها في مكان واحد. / أضف مناسبة                | No occasions yet / … / Add occasion                      | **agent**                                              |
| `noResults.title/action`                                                                                     | لا توجد نتائج / مسح البحث                                                                      | No results / Clear search                                | **agent** (Persons pattern)                            |
| `loadFailed`, `retry`                                                                                        | تعذّر تحميل المناسبات. / إعادة المحاولة                                                        | …                                                        | **agent**                                              |
| `form.addTitle/editTitle/context/identityCaption`                                                            | إضافة مناسبة جديدة / تعديل المناسبة / دفتر المناسبات / توثيق مناسبة لجمع وحصر معاملات النقطة   | …                                                        | export / **agent** (editTitle)                         |
| `form.title/titlePlaceholder/type/typePlaceholder/date/datePlaceholder/notes/notesPlaceholder/linkNote/save` | (table above)                                                                                  | …                                                        | export / **agent** (typePlaceholder, datePlaceholder)  |
| `form.titleRequired/titleTooLong/typeRequired/notesTooLong`                                                  | اسم المناسبة مطلوب / … / اختر نوع المناسبة / …                                                 | …                                                        | **agent**                                              |
| `date.clear/prevMonth/nextMonth/prevYear/nextYear`                                                           | مسح التاريخ / الشهر السابق / …                                                                 | …                                                        | **agent**                                              |
| `details.*`, `history.*`, `delete.*`, `toast.saved/deleted`, `errors.*`                                      | (Details table above); تم حفظ المناسبة / تم حذف المناسبة                                       | …                                                        | DESIGN.md §24 (saved) / **agent**                      |
