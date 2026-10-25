---

description: "Task list for Feature 003 — Occasions"
---

# Tasks: Occasions

**Input**: Design documents from `/specs/003-occasions/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R17), data-model.md, contracts/
(`rls-policies.md`, `occasions-service.md`, `ui-screens.md`), quickstart.md — spec approved and
clarified 2026-10-22 (Q1 archive, Q2 six fixed types, Q3 Occasion Details, type starts
unselected); plan decisions approved 2026-10-22 (B1 = A custom `DatePickerSheet`, B2 = A extract
`FormScreen` + `NotesCard` and use in Persons + Occasions, R3 icons).

**Tests**: Included — Constitution VII, `specs/testing-strategy.md`, research R17: unit tests
(validation, dates, type list, search, error mapping, i18n parity), mocked integration tests per
mutation flow (`npm test`, options/observer style like `tests/integration/persons/`, no React
Native Testing Library — ADR-020), and a live RLS suite (`npm run test:integration`).

**Organization**: grouped by user story (US1–US5, priorities from `spec.md`).

**Gated tasks**: tasks marked **⛔ GATED** touch the remote dev project (apply migrations, live
tests, advisors) or need the emulator. They MUST NOT run until the user explicitly approves that
exact step. No task performs a Git write (Constitution X).

**Persons changes (approved B2 = A)**: only T018 and T019 edit Persons files, and only to swap
inline layout for the extracted shared components. Persons appearance, behavior, navigation and
accessibility must stay identical. No Authentication file is edited.

**Not built (approved scope)**: transactions table, transaction linking/listing, money totals per
occasion, record-transaction action, archived-occasion list, restore, custom type names, filter
control on the Occasions list.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

Single Expo Router mobile app, per `plan.md` §Project Structure:
- `supabase/migrations/` — SQL (written here, applied only in a gated task)
- `src/app/(app)/(tabs)/occasions.tsx` — root tab screen (BottomNavigation visible)
- `src/app/(app)/occasion/...` — pushed screens (no BottomNavigation)
- `src/features/occasions/...` — hooks, schema, search, type icons, shared form
- `src/services/occasions/...` — the only module touching Supabase for occasions
- `src/design-system/...` — shared tokens + components (take icons/copy as props; never import features)
- `src/lib/dates.ts` — pure date helpers
- `src/types/occasions.ts`, `src/i18n/...` — types and translations
- `tests/unit/...`, `tests/integration/...`, `tests/helpers/...`

Visual contract for every screen/component task: `contracts/ui-screens.md` and DESIGN.md §10, §15,
§19, §20, §21, §22, §23, §24, §28, §33, §34; Stitch `files/design/exports/occasions_list/`,
`files/design/exports/add_edit_occasion_unified_inputs/`, and `person_details_canonical` for the
Details pattern. Token values only (`src/design-system/tokens.ts`, `fontFamily` = Tajawal for
Arabic) — no raw hex/px from the exports. Every text style includes `fontFamily` from tokens.

---

## Phase 1: Setup (Schema, Types, i18n Plumbing)

**Purpose**: data definitions, plumbing and design documentation every story needs.

- [X] T001a [P] Document Occasions in `files/design/DESIGN.md` from the approved `contracts/ui-screens.md`, Stitch `occasions_list` / `add_edit_occasion_unified_inputs` and `person_details_canonical` — documentation only, no UI beyond those contracts: §10 add the `FormSelector` row (grouped label, leading icon, value/placeholder, mirrored chevron, error) and the date selector = `DatePickerSheet` (month grid in `BottomSheet`, Saturday/Sunday week start, today mark, clear action), plus `FormScreen` (identity header, info note, pinned save footer) as the grouped-form layout shared by Persons and Occasions; §15/§16 row family: add `OccasionRow` (type icon well, title, `type • date` caption, `info` count badge, chevron); §19 add Occasion Details to the "Do NOT show" list and state that the Occasions tab has shipped (Transactions/Settings remain coming-soon); §22 add the type picker (`OptionList`) and date picker as BottomSheet uses; §33 Occasions List and §34 Add/Edit Occasion concrete layouts with the export references and approved deviations (type unselected placeholder, empty date, approved icons); new Occasion Details section (detail header, `المعاملات المرتبطة` empty state, `NotesCard`, bottom delete, no balance card); mention `NotesCard` under Person Details §28 as the shared notes card. Persons' documented appearance is unchanged.
- [X] T001 [P] Write migration `supabase/migrations/0006_create_occasions.sql` per `data-model.md`: table `public.occasions` with `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade`, `title text not null check (title = btrim(title) and char_length(title) between 1 and 100)`, `type text not null check (type in ('wedding','engagement','marriage_contract','newborn','birthday','other'))`, `occasion_date date null`, `notes text null check (notes is null or (notes = btrim(notes) and char_length(notes) between 1 and 500))`, `archived_at timestamptz null`, `created_at`/`updated_at timestamptz not null default now()`; index `occasions_user_id_idx (user_id)`; trigger `occasions_set_updated_at` using `extensions.moddatetime (updated_at)`; table comment (archive-only, titles not unique, no closed state). Header comment like `0003`. Do NOT apply.
- [X] T002 [P] Write migration `supabase/migrations/0007_occasions_rls.sql` per `contracts/rls-policies.md`: `enable row level security`; policies `occasions_select_own` (select, `user_id = (select auth.uid())`), `occasions_insert_own` (insert, with check `user_id = (select auth.uid()) and archived_at is null`), `occasions_update_own_active` (update, using `user_id = (select auth.uid()) and archived_at is null`, with check `user_id = (select auth.uid())`); no delete policy, with the explanatory comment like `0004`. Do NOT apply.
- [X] T003 [P] Create `src/types/occasions.ts`: `OCCASION_TYPES = ['wedding','engagement','marriage_contract','newborn','birthday','other'] as const` (display order, research R3), `OccasionType`, `Occasion` (`id, title, type, date: string | null` as `YYYY-MM-DD`, `notes, archivedAt, createdAt, updatedAt`), `OccasionInput` (`title, type, date, notes` — never `user_id`/`archived_at`) per `data-model.md` §App types.
- [X] T004 [P] Create `src/i18n/locales/ar/occasions.json` and `src/i18n/locales/en/occasions.json` with every key of `contracts/ui-screens.md` §Copy (export text verbatim; agent-written copy as listed): list, `row.transactions_*` Arabic plural forms zero/one/two/few/many/other (en one/other), `types.<six keys>` (ar: `زفاف / فرح`, `خطوبة`, `كتب كتاب / عقد قران`, `سبوع / عقيقة`, `عيد ميلاد`, `أخرى`), `empty.*`, `noResults.*`, `loadFailed`, `retry`, `form.*` (incl. `typePlaceholder`, `datePlaceholder`, `titleRequired`, `titleTooLong`, `typeRequired`, `notesTooLong`), `date.*` (clear, prev/next month, prev/next year, sheet title), `details.*`, `history.*`, `delete.*`, `toast.saved` (`تم حفظ المناسبة`), `toast.deleted`, `errors.network/generic/notFound`.
- [X] T005 Register the `occasions` namespace in `src/i18n/index.ts` (imports for ar/en, `ns` list, both `resources` entries); nothing else in the file changes (depends on T004).
- [X] T006 [P] Add `'<rootDir>/tests/integration/occasions/rls-isolation.test.ts'` to `testMatch` in `jest.integration.config.js` (no other change).

**Checkpoint**: schema written (not applied), types and translations available.

---

## Phase 2: Foundational (Pure Logic, Repository, Shared Components, B2 Extraction)

**Purpose**: everything the screens depend on. **⚠️ No user-story screen work before this phase is done.**

### Pure logic + tests

- [X] T007 [P] Create `src/lib/dates.ts` per research R4/R5: `formatCalendarDate(iso, language)` using `Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year: 'numeric', numberingSystem: 'latn', timeZone: 'UTC' })` on `Date.UTC(y, m - 1, d)`; `todayIso()` (local calendar day, `YYYY-MM-DD`); `parseIsoDate(iso)` → `{ year, month, day } | null` (rejects impossible dates); `monthGrid(year, month, weekStart: 0 | 6)` → weeks of 7 cells (`YYYY-MM-DD` or `null` padding); `weekStartFor(language)` → Saturday (6) for `ar`, Sunday (0) for `en`. No JS `Date` in local time for stored values.
- [X] T008 [P] Unit tests `tests/unit/lib/dates.test.ts`: `formatCalendarDate('2025-07-12','ar')` → `12 يوليو 2025`, `'en'` → `12 July 2025` (Latin digits, no day shift for `2025-01-01` / `2025-12-31`); `parseIsoDate` rejects `2025-02-30` and malformed input; `monthGrid` for Feb 2028 (leap, 29 days), a month starting on Saturday with week start 6 (no leading padding) and 0 (6 padding cells), every week length 7; `weekStartFor`.
- [X] T009 [P] Create `src/features/occasions/schemas.ts` per `data-model.md` §Validation and research R10: `OCCASION_TITLE_MAX_LENGTH = 100`, `OCCASION_NOTES_MAX_LENGTH = 500`; `occasionSchema`: `title` trim, `.min(1, 'form.titleRequired')`, `.max(100, 'form.titleTooLong')`; `type` `''` (unselected) rejected with `form.typeRequired`, otherwise `z.enum(OCCASION_TYPES)`; `date` `''` → `null`, else must be a valid `YYYY-MM-DD` (via `parseIsoDate`); `notes` trim (inner line breaks kept), empty → `null`, `.max(500, 'form.notesTooLong')`; `OccasionFormValues` (`title, type, date, notes` strings); `occasionFormOptions` with `zodFormResolver` (imported from `@/features/auth/schemas`, unchanged) and defaults `{ title: '', type: '', date: '', notes: '' }` (type unselected, date empty — FR-005a).
- [X] T010 [P] Unit tests `tests/unit/occasions/occasionSchema.test.ts`: empty / spaces-only / 101-char title rejected with the right keys; 100-char title accepted and trimmed; `type: ''` → `form.typeRequired`; unknown type rejected; each of the six types accepted; `date: ''` → `null`, `2025-07-12` kept, `2025-02-30` rejected; notes 501 chars rejected, `'  a\nb  '` → `'a\nb'`, `''` → `null`; defaults have `type: ''`.
- [X] T011 [P] Create `src/features/occasions/occasionTypes.ts`: `occasionTypeIcon: Record<OccasionType, LucideIcon>` = `wedding: Cake`, `engagement: Gem`, `marriage_contract: BookOpen`, `newborn: Baby`, `birthday: Gift`, `other: CalendarHeart` (approved R3).
- [X] T012 [P] Unit tests `tests/unit/occasions/occasionTypes.test.ts` + `tests/unit/occasions/i18nParity.test.ts`: every `OCCASION_TYPES` key has an icon and a non-empty `types.<key>` in ar and en; ar/en `occasions` namespaces have identical key sets (plural suffixes compared per language rules) and no empty values; the type list equals the migration's check list (read `supabase/migrations/0006_create_occasions.sql` as text and compare the six quoted keys).
- [X] T013 [P] Create `src/features/occasions/search.ts`: `filterOccasions(items, query)` — title only, using `matchesSearch` imported unchanged from `@/features/persons/search`; empty query → all (research R9). Unit tests `tests/unit/occasions/search.test.ts`: `اسلام` finds `إسلام`, case/space-insensitive, no match → `[]`, order preserved.

### Repository + hooks base

- [X] T014 Create `src/services/occasions/occasionsRepository.ts` per `contracts/occasions-service.md`: `OccasionsRepositoryError` (`network | not_found | server_error`), `toRepositoryError` (`status 0` → network, `PGRST116` → not_found, else server_error) with a `// ponytail:` note (extract a shared helper when Transactions adds a third copy), `OCCASION_COLUMNS`, row mapping (`occasion_date` ↔ `date`, `archived_at` ↔ `archivedAt`, …), `listActiveOccasions()` (`archived_at is null`, `.order('occasion_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false })`), `getOccasion(id)` (active or archived), `createOccasion(input)`, `updateOccasion(id, input)` (`archived_at is null`), `archiveOccasion(id)` (one-way, `.select('id')`, 0 rows → `not_found`). Only editable columns `title, type, occasion_date, notes` are sent; never `user_id`. No delete, no restore (depends on T003).
- [X] T015 [P] Unit tests `tests/unit/occasions/occasionsRepositoryErrors.test.ts`: error classification (status 0, PGRST116, 23514 check violation, 42501 RLS) and row ↔ `Occasion` mapping incl. `occasion_date: null`.
- [X] T016 [P] Create `tests/helpers/fakeOccasionsBackend.ts`: in-memory fake of the PostgREST calls the repository makes (select/insert/update with `is('archived_at', null)`, ordering by date desc nulls last then `created_at` desc, `.single()` → PGRST116, `status 0` network mode), modeled on `tests/helpers/fakePersonsBackend.ts` (which stays unchanged).
- [X] T017 Create `src/features/occasions/useOccasions.ts` base per `contracts/occasions-service.md`: `occasionsKeys`, `occasionsMutationKeys` (`save`, `archive`), `occasionTransactionCount(_id)` returning `0` with `// ponytail: always 0 until the Transactions feature; replace with its count query`, `occasionsErrorKey(error)`, `occasionsListQueryOptions` / `occasionDetailQueryOptions(id)` (`retry: false`), `saveOccasionMutationOptions` / `archiveOccasionMutationOptions` invalidating `['occasions']` only. Reuse `guardedMutate` from `@/features/persons/usePersons` (unchanged) (depends on T014).

### Shared components (DESIGN.md canonical) and B2 extraction

- [X] T018 [P] Extract `src/design-system/FormScreen.tsx` from `src/features/persons/PersonForm.tsx` (B2 = A): `KeyboardAvoidingView` (`behavior="padding"`, `keyboardVerticalOffset={-insets.bottom}`, bug-030 comment kept) + `ScrollView` (`keyboardShouldPersistTaps="handled"`) + decorative identity header (icon prop in the circular `surfaceSubtle` well, caption; hidden from accessibility) + `children` (the `FormGroup`) + info note (`Info` icon + text prop) + pinned footer (error text with `accessibilityRole="alert"` shown when `errorText` and not pending, primary `Button` with `Check`, `loading`). Identical styles/tokens to today's inline code. Then change `PersonForm.tsx` to render through `FormScreen` (same props, same keys, same order) — no visual, behavior, navigation or accessibility change.
- [X] T019 [P] Extract `src/design-system/NotesCard.tsx` from `src/app/(app)/person/[id]/index.tsx` (B2 = A): `FormGroup` card with `NotebookText` icon + header-role title + body text, same styles (`alignItems: 'flex-start'` comment kept). Then change Person Details to render `<NotesCard title={t('details.notesTitle')} text={person.notes} />` in the same place — no other change to the screen.
- [X] T020 Persons no-regression check for T018/T019: `npm test` — all `tests/unit/persons/*` and `tests/integration/persons/*` pass unchanged; `npm run typecheck`, `npm run lint` clean; diff of `PersonForm.tsx` and `person/[id]/index.tsx` contains only the swap to the shared components (record in `specs/003-occasions/checklists/design-review.md` §Persons regression, created here).
- [X] T021 [P] Create `src/design-system/FormSelector.tsx` (research R6, DESIGN.md §10): grouped-form row inside `FormGroup` — caption label (muted, bold caption), leading non-directional icon (prop), value (body strong) or placeholder (`textMuted`) when `value` is null, direction-aware chevron at the end (mirrors via `i18n.dir()`), error helper text under the value line, focus/error ring like grouped `TextInput`; one `Pressable` with `accessibilityRole="button"`, label + value-or-placeholder as accessibility label, `accessibilityHint` prop; ≥ 44 dp. Props: `label, value, placeholder, icon, onPress, errorText?, accessibilityHint?`.
- [X] T022 [P] Create `src/design-system/OptionList.tsx` (research R6): vertical list for use inside `BottomSheet` — each row = optional leading icon + label + `Check` on the selected value; `accessibilityRole="radio"`, `accessibilityState={{ selected }}`; tap calls `onSelect(value)`; generic `<T extends string>`. Pressed tint = `background`.
- [X] T023 Create `src/design-system/DatePickerSheet.tsx` (B1 = A, research R5; depends on T007 `dates.ts` — start after T007, parallel with T021/T022/T024): wraps the shared `BottomSheet` (title, `CalendarDays` icon, close label props); header row: previous-year / previous-month / month-year label (`Intl` in app language) / next-month / next-year icon buttons (chevrons mirror in RTL, each with an accessibility label); weekday row starting at `weekStartFor(language)` (Saturday ar, Sunday en); 7-column day grid from `monthGrid`; today marked (ring), selected day `primary` background + `primaryText`; each day `accessibilityRole="button"`, label = `formatCalendarDate`, `accessibilityState={{ selected }}`; tap day → `onSelect(iso)` (caller closes); neutral `Button` clear action (label prop) shown only when a date is selected → `onClear()`; opens on the selected date's month or today's. No new dependency; tokens only; works in light/dark.
- [X] T024 [P] Create `src/design-system/OccasionRow.tsx` (research R7, Stitch `occasions_list`): start = rounded `surfaceSubtle` icon well with the `icon` prop; title (body strong, one line, ellipsis, `alignItems: 'flex-start'` like `PersonRow`) over caption (`textMuted`, one line); end = shared `Badge` tone `info` with `countLabel` above a direction-aware chevron; whole row one `Pressable`, pressed tint `background`, `accessibilityRole="button"`, label `title, caption, countLabel`. Props: `title, caption, countLabel, icon, onPress`.

**Checkpoint**: logic tested, repository + hooks base ready, shared components exist, Persons still identical.

---

## Phase 3: User Story 1 — Add an occasion (Priority: P1) 🎯 MVP

**Goal**: a signed-in user creates an occasion (title, explicitly chosen type, optional date, optional notes).

**Independent Test**: open Add Occasion, enter title, choose a type, save → mocked flow stores it and invalidates `['occasions']`; on device the new row appears in the list (with US2).

- [X] T025 [P] [US1] Mocked integration test `tests/integration/occasions/occasions-create.test.ts` (fake backend, options/observer style): create with title + type only → stored with `date: null`, `notes: null`; with date + notes → stored; same title twice → two rows; network failure → `errors.network` and no row; double `guardedMutate` while pending → one row; success invalidates `['occasions']` and not `['persons']`.
- [X] T026 [US1] Add `useSaveOccasion(id?)` to `src/features/occasions/useOccasions.ts`: create (no `id`) or update; `guardedMutate`; success → `router.back()`; returns `{ save, saving, errorKey }` (depends on T017).
- [X] T027 [US1] Create `src/features/occasions/OccasionForm.tsx` (one Add/Edit form, `contracts/ui-screens.md` §Add/Edit): `FormScreen` with identity icon `Cake` + `form.identityCaption`, info note `form.linkNote`, save `form.save`; inside `FormGroup`: grouped `TextInput` title (`Cake`, `اسم المناسبة *`, placeholder `مثال: فرح أحمد ومنى`); `FormSelector` type (`Tag`, `نوع المناسبة *`, placeholder `form.typePlaceholder`, value = `types.<key>` or null — **never preselected**) opening a `BottomSheet` (`Tag` icon, title) with `OptionList` of the six types in `OCCASION_TYPES` order with `occasionTypeIcon` (tap = set value + close); `FormSelector` date (`CalendarDays`, `تاريخ المناسبة (اختياري)`, placeholder `form.datePlaceholder`, value = `formatCalendarDate`) opening `DatePickerSheet` (select = set + close; clear = `''` + close); grouped multiline `TextInput` notes (`SquarePen`, `ملاحظات (اختياري)`, placeholder `المكان أو قاعة الاحتفال، تفاصيل أخرى...`). React Hook Form + `occasionFormOptions`; field errors translated in their rows; failed save keeps all values (FR-018). Sheet open state is local `useState` (no Zustand).
- [X] T028 [US1] Create route `src/app/(app)/occasion/new.tsx`: `AppHeader` variant `form` (close `X` → `router.back()`, title `form.addTitle`, trailing caption `form.context` `دفتر المناسبات`, close accessibility label) + `OccasionForm` wired to `useSaveOccasion()`; no BottomNavigation (pushed on the `(app)` stack).

**Checkpoint**: Add Occasion works end-to-end against the fake backend; screen reachable once US2 adds the list entry.

---

## Phase 4: User Story 2 — Browse and search occasions (Priority: P1) 🎯 MVP

**Goal**: Occasions tab lists active occasions newest first, with search, total, states; tab leaves coming-soon.

**Independent Test**: with seeded fake occasions, list order is dated-desc then undated, search narrows by title, empty/no-results/error states map correctly; on device the tab navigates.

- [X] T029 [P] [US2] Mocked integration test `tests/integration/occasions/occasions-list.test.ts`: archived rows excluded; order `2025-07-12`, `2025-06-15`, then undated (newest created first); `filterOccasions` with search; network failure → `errors.network`, retry refetches; empty list → `[]`; `occasionTransactionCount` returns `0` for every row; 200-occasion search smoke check (SC-002): seed 200 occasions in the fake backend, `filterOccasions` over the loaded list with an Arabic query returns the correct matches and completes well under one frame budget (assert < 50 ms on the test machine; a smoke guard, not a benchmark).
- [X] T030 [US2] Add `useOccasions()` to `src/features/occasions/useOccasions.ts`: `{ occasions, loading, error, retry }` from `occasionsListQueryOptions` (server order kept), manual retry only (depends on T017).
- [X] T031 [US2] Create `src/app/(app)/(tabs)/occasions.tsx` per `contracts/ui-screens.md` §Occasions List: `AppHeader` root, title `سجل المناسبات`, trailing compact primary `Button` `أضف مناسبة` with `Plus` → `/occasion/new`; `SearchInput` (placeholder `بحث في المناسبات...`, clear label, **no** `onFilterPress`); when rows exist: section header `total` (`إجمالي المناسبات (n)`, all active, not search-narrowed) / `sortedNewest` (`مرتبة حسب الأحدث`), `FormGroup` of `OccasionRow` (icon `occasionTypeIcon[type]`, caption `types.<type>` + ` • ` + `formatCalendarDate(date)` when dated, `countLabel` = `count === 0 ? t('row.transactions_zero') : t('row.transactions', { count })` with `count = occasionTransactionCount(id)` — the zero label is selected explicitly so it never depends on `Intl.PluralRules` being available in Hermes (no screen uses i18next plurals yet; research R8), press → `/occasion/{id}`), centered footnote; loading `ActivityIndicator`; load error + `retry` Button; empty `EmptyState` + add action; no-results `EmptyState` + clear-search action; `Toast`s `toast.saved` / `toast.deleted` via `useMutationToast(occasionsMutationKeys.*)` (imported unchanged from `@/features/persons/useMutationToast`).
- [X] T032 [US2] Update `src/app/(app)/(tabs)/_layout.tsx` (FR-014, research R13): `tabNames` gains `occasions: 'occasions'`; `comingSoonTabs` becomes `['transactions', 'settings']`; add `<Tabs.Screen name="occasions" />`; update the two doc comments. Home and Persons tabs and the coming-soon toast behavior unchanged.

**Checkpoint (MVP)**: US1 + US2 — users can add and browse/search occasions from the Occasions tab.

---

## Phase 5: User Story 3 — View an occasion's details (Priority: P2)

**Goal**: tapping a row opens Occasion Details (Person Details pattern, no balance).

**Independent Test**: `useOccasion(id)` returns the occasion (active or archived) with count `0`; missing/other user's id → `errors.notFound`; on device the details match `contracts/ui-screens.md`.

- [X] T033 [P] [US3] Mocked integration test `tests/integration/occasions/occasions-detail.test.ts`: active occasion loads; archived occasion still loads (FR-022 resolvable); unknown id → `not_found` → `errors.notFound`; network → `errors.network`; `transactionCount` = 0.
- [X] T034 [US3] Add `useOccasion(id)` to `src/features/occasions/useOccasions.ts`: `{ occasion, transactionCount, loading, error, retry }` (depends on T017).
- [X] T035 [US3] Create `src/app/(app)/occasion/[id]/index.tsx` per `contracts/ui-screens.md` §Occasion Details: `AppHeader` detail (back mirrored → `router.back()`, title = occasion title, subtitle `types.<type>` + ` • ` + formatted date when set, trailing `HeaderIconAction` `Pencil` → `/occasion/{id}/edit`, hidden when archived); section title `history.title` (`المعاملات المرتبطة`) + `EmptyState` `history.empty.*` while `transactionCount === 0` (no mock rows); `NotesCard` (`details.notesTitle`) only when notes exist; save `Toast` via `useMutationToast(occasionsMutationKeys.save)`; loading / error + retry / `not_found` + `details.backToList` (→ `router.dismissTo('/occasions')`) states as Person Details; no Balance Summary, no record-transaction action, no BottomNavigation. Delete button added in US5.

**Checkpoint**: list → details → back works.

---

## Phase 6: User Story 4 — Edit an occasion (Priority: P2)

**Goal**: change title/type/date/notes through the same form.

**Independent Test**: update flow changes stored values, clears date/notes to null, re-sorts the list, rejects archived rows with `not_found`.

- [X] T036 [P] [US4] Mocked integration test `tests/integration/occasions/occasions-update.test.ts`: title/type change stored; date and notes cleared → `null`; list order reflects the new date; empty title rejected by schema (no request); update of an archived row → `errors.notFound`; success invalidates list + detail.
- [X] T037 [US4] Create route `src/app/(app)/occasion/[id]/edit.tsx`: loads via `useOccasion(id)`; `AppHeader` form with title `form.editTitle` (`تعديل المناسبة`) and `form.context`; `OccasionForm` with `initialValues` (`title`, `type`, `date ?? ''`, `notes ?? ''`) and `useSaveOccasion(id)`; loading / error / `not_found` (+ `details.backToList`) states; archived occasion → `not_found` state, never an editable form.

**Checkpoint**: details → edit → save → details/list updated without manual refresh.

---

## Phase 7: User Story 5 — Delete (archive) an occasion (Priority: P3)

**Goal**: delete = one-way archive with confirmation; no restore.

**Independent Test**: archive removes the row from the active list, keeps it readable by id, second archive → `not_found`.

- [X] T038 [P] [US5] Mocked integration test `tests/integration/occasions/occasions-archive.test.ts`: archive sets `archived_at`; list excludes it; `getOccasion` still returns it (resolvable); archiving again → `not_found`; network failure → `errors.network`, row unchanged; success invalidates `['occasions']`.
- [X] T039 [US5] Add `useArchiveOccasion(id)` to `src/features/occasions/useOccasions.ts`: `guardedMutate`; success → `router.dismissTo('/occasions')`; returns `{ archive, archiving, errorKey, reset }` (depends on T017).
- [X] T040 [US5] In `src/app/(app)/occasion/[id]/index.tsx`: bottom full-width `destructive-outline` `Button` `details.delete` (`حذف المناسبة`, hidden when archived, `marginTop: 'auto'` like Person Details) → shared `Dialog` (`delete.title` `حذف المناسبة؟`, `delete.body`, `delete.cancel`, destructive `delete.confirm`, `confirmLoading`, `errorText` on failure, cancel resets the mutation).

**Checkpoint**: all five stories functional against the fake backend.

---

## Phase 8: Polish, Verification & Gated Checks

**Purpose**: audits, live database, device, visual comparison.

- [X] T041 [P] Copy/RTL/token audit of all new and changed files: no hardcoded user-facing strings (every `t()` key exists in ar + en), no raw hex/numeric style values outside `tokens.ts`, every text style has `fontFamily`, only back/chevrons mirror (type icons, `X`, `Tag`, `CalendarDays`, `Pencil`, `Info` never), no `left`/`right` in screens, design-system files import no feature code; fix findings.
- [X] T042 Run `npm run typecheck`, `npm run lint`, `npm test` (all auth + persons + occasions suites) and `npx prettier --check` on changed files only; record counts in `specs/003-occasions/checklists/design-review.md` §Checks. Authentication files untouched (`git diff --stat` shows none).
- [X] T043 ⛔ GATED (user approval) Apply `0006_create_occasions.sql` then `0007_occasions_rls.sql` to the dev project via Supabase MCP `apply_migration`; verify live: columns/defaults/checks, FK `profiles(id) on delete cascade`, `occasions_user_id_idx`, `occasions_set_updated_at`, RLS enabled, exactly the 3 policies of `contracts/rls-policies.md`, no delete policy; persons/profiles objects unchanged.
- [X] T044 ⛔ GATED (after T043) Write and run the live suite `tests/integration/occasions/rls-isolation.test.ts` (`npm run test:integration`, test users A/B from `.env.test.local`, publishable key only, self-skips without env): guarantees G1–G12 of `contracts/rls-policies.md`; suite archives what it creates. Auth and persons live suites must still pass.
- [X] T045 ⛔ GATED (after T043) Supabase security + performance advisors on the dev project: no new warning for `occasions` (fresh-table `unused_index` INFO acceptable); record pre-existing warnings unchanged.
- [X] T046 ⛔ GATED (emulator) Quickstart §5 steps 1–13 in Arabic, light theme, on `Nuqta_API_34` (debug APK + Metro): add/list/search/details/edit/delete/offline flows, type never preselected, date sheet (Saturday week start, month/year navigation, today mark, clear), list order, every row badge reads exactly `لا معاملات` (Arabic zero label; check uiautomator text and Metro log for no i18next plural/Intl warning), Occasions tab navigates while Transactions/Settings stay coming-soon; record results.
- [X] T047 ⛔ GATED (emulator) Visual comparison against Stitch: screenshot Occasions List vs `files/design/exports/occasions_list/screen.png` and Add Occasion vs `files/design/exports/add_edit_occasion_unified_inputs/screen.png` (same sample data where possible); Details vs `person_details_canonical` structure (minus balance card). List every difference as approved token mapping (Tajawal font, shadows), approved decision (type placeholder instead of the export's preselected `زفاف / فرح`, empty date, `Gift`/`Baby` icons, `لا معاملات` badge) or a defect to fix; then walk the DESIGN.md §54 checklist item by item for Occasions List, Add/Edit Occasion and Occasion Details (Arabic RTL + English LTR, light + dark, zero hardcoded strings — SC-005) and record pass/fail per item in `checklists/design-review.md`.
- [X] T048 ⛔ GATED (emulator) Quickstart §5 steps 14–16: dark theme (lists, sheets, calendar, dialog), English LTR via a temporary local `lng: 'en'` in `src/i18n/index.ts` (week starts Sunday, `12 July 2025`, chevrons mirrored) — **revert and verify the revert**; user B sees none of A's occasions.
- [X] T049 ⛔ GATED (emulator) Quickstart §5 step 17 — Persons regression after B2: Add Person (keyboard open, footer lifted), Edit Person, Person Details with notes card, delete Dialog, in Arabic light + dark and English; compare with the 2026-10-22 entries in `specs/002-persons/checklists/design-review.md`; uiautomator/TalkBack labels unchanged. Any difference is a defect.
- [X] T050 Update `.wolf/STATUS.md`, `.wolf/anatomy.md` (new files), `.wolf/memory.md`; mark tasks `[X]` only with recorded evidence. No commit (Git writes need an explicit request).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T005 after T004. T001a (DESIGN.md) is independent of the other Setup tasks and should finish before the shared-component tasks T018–T024 so they implement the documented visuals.
- **Foundational (Phase 2)**: after Setup. T014 → T017; T018 ∥ T019 → T020; T021, T022, T024 parallel; T023 after T007.
- **US1 (Phase 3)**: after Phase 2 (needs T009, T011, T017, T018, T021–T023).
- **US2 (Phase 4)**: after Phase 2 (needs T013, T017, T024); independent of US1 code, but the add action routes to US1's screen.
- **US3 (Phase 5)**: after Phase 2 (needs T019 `NotesCard`); entered from US2 rows.
- **US4 (Phase 6)**: after US1 (reuses `OccasionForm`, `useSaveOccasion`) and US3 (entry point).
- **US5 (Phase 7)**: after US3 (edits the Details screen).
- **Polish (Phase 8)**: after all stories. Gated order: T043 → T044, T045; emulator T046–T049 after T043 (the app needs the table).

### Within each story

Test task first (fails until implemented) → hook → component/route.

### Parallel Opportunities

- Phase 1: T001a, T001, T002, T003, T004, T006 in parallel.
- Phase 2: T007/T008, T009/T010, T011/T012, T013, T015, T016, T021, T022, T024 in parallel; T023 once T007 is done; T018 and T019 in parallel (different files), T020 after both.
- Stories: US1 and US2 in parallel after Phase 2; US3 in parallel with US1.

## Parallel Example: Foundational

```text
Task: "T007 Create src/lib/dates.ts"            Task: "T009 Create src/features/occasions/schemas.ts"
Task: "T021 Create src/design-system/FormSelector.tsx"   Task: "T024 Create src/design-system/OccasionRow.tsx"
```

## Parallel Example: User Story 1 + 2

```text
Task: "T025 [US1] occasions-create.test.ts"     Task: "T029 [US2] occasions-list.test.ts"
Task: "T027 [US1] OccasionForm.tsx"             Task: "T031 [US2] (tabs)/occasions.tsx"
```

---

## Implementation Strategy

### MVP First (US1 + US2, both P1)

1. Phase 1 → Phase 2 (incl. B2 extraction + Persons no-regression T020).
2. US1 (add) + US2 (list/tab) → **STOP and VALIDATE** with `npm test`; device check needs T043.
3. Then US3 → US4 → US5, each validated by its mocked test.
4. Phase 8 audits, then the gated live/device/visual steps one approval at a time.

### Incremental Delivery

Setup + Foundational → US1+US2 (MVP) → US3 → US4 → US5 → verification. Each step keeps Persons
and Authentication green (`npm test`).

---

## Notes

- 51 tasks (T001a–T050; T001a added by the 2026-10-22 analysis remediation without renumbering); [P] = different files, no dependency on an incomplete task.
- Tick `[X]` only with evidence (test run, device record); verify against the repo, not memory.
- No task stages, commits, pushes, or creates branches.
