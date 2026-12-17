---
description: 'Task list for Feature 002 — Persons'
---

# Tasks: Persons

**Input**: Design documents from `/specs/002-persons/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R19), data-model.md, contracts/
(`rls-policies.md`, `persons-service.md`, `ui-screens.md`), quickstart.md — approved 2026-10-20,
including the Stitch design alignment and decisions DA1–DA7; **scope revised 2026-10-21**
(DA1–DA6 reversed, spec.md §Clarifications Session 2026-10-21).

**Scope revision note (2026-10-21)**: T001–T068 stay as completed. Phase 9 (T069–T092) adds the
Stitch elements previously excluded: relationship + notes (migration 0005), filter chips + filter
sheet, row caption, call action, notes card, five-tab bar with coming-soon tabs. Where a Phase 1–8
task text says "no notes / no relationship / no filter / only Home + Persons", Phase 9 supersedes
it; those completed tasks are not rewritten so the history stays readable.

**Regeneration note (2026-10-20)**: regenerated after the Stitch export alignment
(`specs/design/exports/{persons_list_canonical,person_details_canonical,add_edit_person}`) and the
approved DA1–DA7 decisions. Replaces the earlier 61-task version entirely; IDs are renumbered and
no old numbering remains. Main differences: shared-component extensions (AppHeader variants,
Button icon/compact, TextInput grouped + LTR digits + leading icon, new FormGroup) move into
Foundational; screens follow the exported layouts; `PersonRow` shows the number without currency;
delete is a bottom `destructive-outline` Button (DA7); an Authentication no-regression check is
added.

**Tests**: Included — Constitution VII, `specs/testing-strategy.md`, research R15: unit tests
(balance, money, validation, search, error mapping), mocked integration tests for every mutation
flow (`npm test`, options/observer style like `tests/integration/auth/`, no React Native Testing
Library — ADR-020), and a live RLS suite (`npm run test:integration`).

**Organization**: grouped by user story (US1–US5, priorities from `spec.md`).

**Gated tasks**: tasks marked **⛔ GATED** touch the remote dev project (apply migrations, live
tests, advisors) or need the emulator. They MUST NOT run until the user explicitly approves that
exact step. No task performs a Git write (Constitution X).

**Not built (approved decisions)**: `TransactionRow`, transactions table, record-transaction CTA,
screens for unbuilt tabs, last-activity/occasion row text, archived list, restore. (DA1–DA6 items
were in this list until 2026-10-21; Phase 9 builds them.)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: Which user story this task belongs to (US1–US5)
- Include exact file paths in descriptions

## Path Conventions

Single Expo Router mobile app, per `plan.md` §Project Structure:

- `supabase/migrations/` — SQL (written here, applied only in a gated task)
- `src/app/(app)/(tabs)/...` — root tab screens (BottomNavigation visible)
- `src/app/(app)/person/...` — pushed screens (no BottomNavigation)
- `src/features/persons/...` — hooks, schema, search, shared form
- `src/services/persons/...` — the only module touching Supabase for persons
- `src/design-system/...` — shared tokens + components
- `src/lib/...` — pure money/balance helpers
- `src/types/...`, `src/i18n/...` — types and translations
- `tests/unit/...`, `tests/integration/...`, `tests/helpers/...`

Visual contract for every screen/component task: `contracts/ui-screens.md` (screen structure,
export → token table) and DESIGN.md §10, §16, §17, §19, §20, §27, §28, §32. Token values only — no
raw hex/px from the exports.

---

## Phase 1: Setup (Schema, Types, i18n Plumbing)

**Purpose**: Write the schema and shared scaffolding. Nothing is applied to a remote database.

- [x] T001 Create `supabase/migrations/0003_create_persons.sql` per data-model.md §Table: `create extension if not exists moddatetime schema extensions;` table `public.persons` with `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade`, `name text not null` with check `name = btrim(name) and char_length(name) between 1 and 100`, `phone text null` with check `phone is null or phone ~ '^\+?[0-9]{7,15}$'`, `archived_at timestamptz null`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`; index `persons_user_id_idx on public.persons (user_id)`; `before update` trigger `extensions.moddatetime(updated_at)`; table comment citing ADR-012/ADR-017; header comment in the style of `0001_create_profiles.sql`.
- [x] T002 [P] Create `supabase/migrations/0004_persons_rls.sql` per contracts/rls-policies.md: `alter table public.persons enable row level security;` and exactly three policies — `persons_select_own` (select, `using (user_id = (select auth.uid()))`), `persons_insert_own` (insert, `with check (user_id = (select auth.uid()) and archived_at is null)`), `persons_update_own_active` (update, `using (user_id = (select auth.uid()) and archived_at is null)`, `with check (user_id = (select auth.uid()))`). No delete policy; comment explains why (ADR-012; account deletion cascades from `profiles`, ADR-016).
- [x] T003 [P] Create `src/types/persons.ts`: `Person { id; name; phone: string | null; archivedAt: string | null; createdAt; updatedAt }` and `PersonInput { name: string; phone: string | null }` (data-model.md §Domain types; no `userId`).
- [x] T004 [P] Create `src/i18n/locales/{ar,en}/common.json` and `src/i18n/locales/{ar,en}/persons.json` (empty objects) and register namespaces `common` and `persons` in `src/i18n/index.ts` (`ns`, `resources`); keep `defaultNS: 'auth'` and every other setting unchanged.

**Checkpoint**: `npm run typecheck` clean; migrations reviewed, not applied.

---

## Phase 2: Foundational (Pure Logic, Repository Base, Shared Components, Tabs)

**Purpose**: Blocking prerequisites for all user stories.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Pure logic and data base

- [x] T005 [P] Create `src/lib/balance.ts`: `deriveBalance(items: { direction: 'RECEIVED' | 'PAID'; amountMinor: number }[]): { balanceMinor: number; status: 'positive' | 'negative' | 'settled' }` — `balanceMinor = Σ RECEIVED amountMinor − Σ PAID amountMinor`, integers only; `> 0` positive, `< 0` negative, `= 0` settled (data-model.md §Derived balance).
- [x] T006 [P] Unit test `tests/unit/lib/balance.test.ts`: empty → `0`/`settled`; all received; all paid; mixed positive, negative, exactly equal; integer results.
- [x] T007 [P] Create `src/lib/money.ts`: `formatAmount(amountMinor: number, language: 'ar' | 'en'): string` per research R9 — absolute value; `Intl.NumberFormat(language, { numberingSystem: 'latn', useGrouping: true, minimumFractionDigits: 0, maximumFractionDigits: 2 })`; minor → major via integer division/remainder (no float multiplication); number only (currency label comes from translations).
- [x] T008 [P] Unit test `tests/unit/lib/money.test.ts`: `0` → `"0"`; `100000` → `"1,000"`; `150` → `"1.5"`; negative → absolute; Arabic uses Latin digits; the same format for zero and non-zero (no `0.00`).
- [x] T009 [P] Create `src/features/persons/schemas.ts`: Zod `personSchema` → `PersonInput`. `name`: trim → required (`persons:form.nameRequired`) → max 100 (`persons:form.nameTooLong`). `phone`: trim → empty ⇒ `null` → map `٠–٩` and `۰–۹` to ASCII → remove spaces, `-`, `(`, `)` → must match `^\+?[0-9]{7,15}$` (`persons:form.phoneInvalid`). Export `PERSON_NAME_MAX_LENGTH = 100` and `personFormOptions` using the existing exported `zodFormResolver` from `src/features/auth/schemas.ts` (import only — not modified).
- [x] T010 [P] Unit test `tests/unit/persons/personSchema.test.ts`: trims name; rejects `""`, `"   "`, 101 chars; accepts 100; phone `""`/`"  "` → `null`; `٠١٠١٢٣٤٥٦٧٨` → `01012345678`; `+20 (10) 123-4567` → `+20101234567`; rejects `12ab`, 6 digits, 16 digits.
- [x] T011 Create `src/services/persons/personsRepository.ts` base: import `supabase` from `src/services/auth/supabaseClient.ts` (import only); `PersonsRepositoryError` with closed `category: 'network' | 'not_found' | 'server_error'`; `toRepositoryError(error)` (status 0/fetch failure → `network`; `PGRST116`/0 rows → `not_found`; everything else incl. constraint/RLS rejection → `server_error`); `mapPersonRow` (snake_case → `Person`). No delete or restore function, ever.
- [x] T012 [P] Create `tests/helpers/fakePersonsBackend.ts`: in-memory fake of `supabase.from('persons')` (`select`, `insert`, `update`, `eq`, `is`, `single`), owner-scoped like RLS (foreign rows invisible, archived rows not updatable), with switches for network failure and server error (same role as `tests/helpers/fakeAuthBackend.ts`).
- [x] T013 Unit test `tests/unit/persons/personsRepositoryErrors.test.ts` (after T011, T012): network → `network`; `PGRST116`/0 rows → `not_found`; 500 and check-constraint rejection → `server_error`.
- [x] T014 Create `src/features/persons/usePersons.ts` base: `personsKeys = { all: ['persons'], list: ['persons','list'], detail: (id) => ['persons','detail',id] }`, mutation keys `['persons','save']` and `['persons','archive']`, and `personTransactions(personId)` returning `[]` with `// ponytail: always [] until the Transactions feature; replace with its repository query` (research R7). No mock rows.
- [x] T015 [P] Fill `src/i18n/locales/{ar,en}/common.json`: `nav.home` (`الرئيسية`), `nav.persons` (`الأشخاص`); `currency.EGP` (`ج.م` / `EGP`); `balance.summaryTitle` (`صافي الحساب`); `balance.row.positive|negative|settled` = `عنده` / `عليك` / `خالص`; `balance.summary.positive|negative|settled` = `ليك فلوس` / `عليك فلوس` / `خالص`; English equivalents. Never `متعادل`. Labels exactly per DESIGN.md §16–17 (deferred decision D1, plan.md).
  > Superseded 2026-12-03 by `specs/005-transactions/spec.md` FR-030: `balance.row.positive|negative` = `عليك` / `عنده`, `balance.summary.positive|negative` = `عليك فلوس` / `ليك فلوس` (en: You owe / Owes you, You owe / You're owed). Applied by a 005 task; T015 stays done as history.

### Shared design-system components (approved extensions + new)

- [x] T016 [P] Extend `src/design-system/Button.tsx` with optional `icon` (a Lucide component rendered before the label, mirrored only if directional) and `size?: 'default' | 'compact'` (compact = export header button height, token-based padding, hit area ≥ 44px via `hitSlop`). Defaults leave every existing auth `Button` unchanged.
- [x] T017 [P] Extend `src/design-system/AppHeader.tsx` with optional props for DESIGN.md §27/§28/§32 variants: `subtitle` (caption under title), `leadingIcon` (root variant circular `primary` icon badge), `trailing` (React node slot for a header `Button` or circular icon actions), `trailingCaption` (muted caption, form variant), and circular `surface` back/icon actions with subtle elevation and ≥ 44px hit area. Existing props/rendering (title + back/close, RTL chevron via `i18n.dir()`) stay identical when the new props are absent.
- [x] T018 [P] Extend `src/design-system/TextInput.tsx` with optional `presentation?: 'default' | 'grouped'` (grouped = DESIGN.md §10 grouped form surface row: caption label above, no own surface/border, row padding `space4`, family focus/error treatment, error text inside the row), optional `leadingIcon` (non-directional Lucide, muted), and optional `ltrDigits` (keeps digit order LTR while the field aligns to the screen's start edge, research R6). Defaults unchanged for auth screens.
- [x] T019 [P] Create `src/design-system/FormGroup.tsx` per DESIGN.md §10: one `surface` container, radius `lg`, subtle elevation token, `divider` between children, no border.
- [x] T020 [P] Create `src/design-system/Badge.tsx` per DESIGN.md §12: radius `radius.badge` (4px); `tone: 'received' | 'paid' | 'neutral' | 'info'` using `received/receivedSurface`, `paid/paidSurface`, `neutral/neutralSurface`; optional `size: 'row' | 'summary'` (summary has larger padding, §17); text label always present.
- [x] T021 Create `src/design-system/PersonRow.tsx` per DESIGN.md §16 (after T007, T015, T020): props `name`, `balanceMinor`, `status`, `onPress`, `accessibilityLabel`; padding `space4`; start: name (body strong, one line, ellipsis, natural script direction); end, stacked and end-aligned (gap `space1`): `formatAmount` number only (no currency), strong weight, `fontVariant: ['tabular-nums']`, color `received` / `paid` / `textMuted` by status, then `Badge` (`balance.row.*`, tone by status); no avatar, initials, or secondary line (DA4); whole row one pressable.
- [x] T022 [P] Create `src/design-system/EmptyState.tsx` per DESIGN.md §21: `title`, optional `body`, optional `actionLabel` + `onAction` (shared `Button`); content-only variation; tokens only; no illustration.
- [x] T023 [P] Create `src/design-system/BottomNavigation.tsx` per DESIGN.md §19: canonical order `home, persons, transactions, occasions, settings` with Lucide `Home`, `Users`, `ReceiptText`, `PartyPopper`, `Settings`; renders only tabs registered by the navigator (Home + Persons now, DA6); `surface` background, top hairline `divider`, bottom safe-area inset; active = `textPrimary`, bold label, stronger icon, `accessibilityState.selected`; inactive `textMuted`; labels via `common:nav.*`; usable as an Expo Router `Tabs` `tabBar`.
- [x] T024 _(code done 2026-10-20; open until the redirect/Account check runs on a device — needs the gated emulator step)_ Create `src/app/(app)/(tabs)/_layout.tsx` (Expo Router `Tabs`, `headerShown: false`, `tabBar` = `BottomNavigation`, screens `index` and `persons` only) and move `src/app/(app)/index.tsx` → `src/app/(app)/(tabs)/index.tsx` with content unchanged (approved plan change 1). Verify the `(auth)` guard's `/(app)` redirect still lands there and its Account button still opens `(app)/account`.
- [x] T025 [P] Create live RLS suite `tests/integration/persons/rls-isolation.test.ts` covering contracts/rls-policies.md G1–G11, same env/skip pattern as `tests/integration/auth/rls-isolation.test.ts` (users A/B; `describe.skip` without env); test rows are archived, never deleted. Add it to `testMatch` in `jest.integration.config.js` (approved plan change 2). Written only — running it is T066 (⛔ GATED).

**Checkpoint**: `npm run typecheck`, `npm run lint`, `npm test` pass (all auth suites unchanged + T006/T008/T010/T013). Auth screens compile with no prop changes at their call sites.

---

## Phase 3: User Story 1 - Add a person (Priority: P1) 🎯 MVP

**Goal**: A signed-in user adds a person (required name, optional phone) from the Persons tab and
sees it in the list.

**Independent Test**: Sign in → Persons tab → `ضيف شخص` → form matches `add_edit_person` →
save `محمد` (no phone) → toast `تم حفظ الشخص`, row shows `0` + `خالص`; add a second `محمد` with a
phone → two rows; restart app → both listed.

### Tests for User Story 1

- [x] T026 [P] [US1] Mocked integration test `tests/integration/persons/persons-create.test.ts` (fake backend, `jest.mock` of `supabaseClient` like auth tests): valid input creates one row and `['persons','list']` then contains it; duplicate name creates a second row (ADR-017, no warning); phone `""` stored as `null`; invalid name/phone rejected by `personSchema` before any repository call; network/server failure surfaces `network`/`server_error` with submitted values still available; a second submit while pending does not call `createPerson` again (FR-016).

### Implementation for User Story 1

- [x] T027 [US1] Add `listActivePersons()` (own rows, `archived_at is null`) and `createPerson(input)` (insert `{ name, phone }`, return mapped row) to `src/services/persons/personsRepository.ts`; errors via `toRepositoryError`.
- [x] T028 [US1] In `src/features/persons/usePersons.ts` add `usePersons()` (list query; sort `a.name.localeCompare(b.name, i18n.language)`; each item carries `deriveBalance(personTransactions(id))`; returns `{ persons, loading, error, retry }`) and `useSavePerson()` create path (key `['persons','save']`; success → invalidate `['persons']`, `router.back()`; error → `errors.network` / `errors.generic`).
- [x] T029 [US1] Create `src/features/persons/PersonForm.tsx` per DESIGN.md §32 / ui-screens.md (React Hook Form + `personFormOptions`): identity header (centered `surfaceSubtle` circle with Lucide `User`, hidden from accessibility, caption `persons:form.identityCaption`); `FormGroup` with two `presentation="grouped"` `TextInput`s — name (label `persons:form.name` = `الاسم بالكامل *`, `leadingIcon` `User`, placeholder `persons:form.namePlaceholder`) and phone (label `persons:form.phone` = `رقم الموبايل (اختياري)`, `leadingIcon` `Phone`, placeholder `persons:form.phonePlaceholder` = `010XXXXXXXX`, `keyboardType="phone-pad"`, `autoComplete="tel"`, `textContentType="telephoneNumber"`, `ltrDigits`); info note (Lucide `Info` + caption `persons:form.balanceNote`); save error message above the footer, values kept; footer pinned to the bottom above the keyboard with full-width primary `Button` (`icon` `Check`, `persons:form.save` = `حفظ الشخص`, `loading`/disabled while pending). Props: `initialValues?`, `onSubmit`, `pending`, `errorKey`. No notes field (DA3), no relationship (DA2).
- [x] T030 [US1] Create `src/app/(app)/person/new.tsx`: `AppHeader` form variant (close action with localized label, title `persons:form.addTitle` = `إضافة شخص جديد`, `trailingCaption` `persons:form.context` = `دفتر الأشخاص`, subtle bottom divider) + `PersonForm` wired to `useSavePerson()`; no BottomNavigation; no separate cancel button.
- [x] T031 [US1] Create `src/app/(app)/(tabs)/persons.tsx` base per DESIGN.md §27: `AppHeader` root variant (`leadingIcon` `Users`, title `persons:title`, `subtitle` `persons:subtitle`, `trailing` compact primary `Button` with `UserPlus` icon `persons:add` → `/person/new`); section header row (`persons:sectionTitle` / `persons:sortedAlphabetically`); active persons as `PersonRow`s inside one grouped surface (`FormGroup`-style container: `surface`, radius `lg`, dividers); footnote `persons:balanceFootnote`; success `Toast` (`persons:toast.saved`) via `useMutationState` on `['persons','save']`; gutter/gaps `space4`; direction via `i18n.dir()`.
- [x] T032 [US1] Add US1 keys to `src/i18n/locales/{ar,en}/persons.json` (Arabic exactly as in the exports): `title` (`الأشخاص`), `subtitle` (`سجل الحسابات والعلاقات المالية`), `add` (`ضيف شخص`), `sectionTitle` (`سجل الأشخاص`), `sortedAlphabetically` (`مرتبة أبجدياً`), `balanceFootnote` (`يتم احتساب الرصيد تلقائياً من واقع المعاملات المسجلة`), `form.addTitle` (`إضافة شخص جديد`), `form.context` (`دفتر الأشخاص`), `form.identityCaption` (`بيانات الشخص للتواصل والمتابعة`), `form.name` (`الاسم بالكامل *`), `form.namePlaceholder` (`مثال: حسام السيد`), `form.phone` (`رقم الموبايل (اختياري)`), `form.phonePlaceholder` (`010XXXXXXXX`), `form.balanceNote` (`سيظهر رصيد الشخص تلقائياً فور تسجيل أول معاملة متبادلة.`), `form.save` (`حفظ الشخص`), `form.close`, `form.nameRequired`, `form.nameTooLong`, `form.phoneInvalid`, `toast.saved` (`تم حفظ الشخص`), `errors.network`, `errors.generic`; English equivalents.

**Checkpoint**: US1 tests pass; add flow works against the mocked backend.

---

## Phase 4: User Story 2 - Browse and search persons (Priority: P1)

**Goal**: The Persons tab has name search plus empty, no-results, loading and error states; each
user sees only their own persons.

**Independent Test**: typing part of a name (including `احمد` for `أحمد`) filters the list;
nonsense shows the no-results state with clear; no persons shows the empty state with an add
action; no filter chips or filter button appear (DA1).

### Tests for User Story 2

- [x] T033 [P] [US2] Unit test `tests/unit/persons/search.test.ts`: case-insensitive; trims query; `احمد` matches `أحمد`/`إحمد`/`آحمد`; `ه` matches `ة`; `ي` matches `ى`; tashkeel/tatweel ignored; Arabic-Indic digits match ASCII; empty query matches all.
- [x] T034 [P] [US2] Mocked integration test `tests/integration/persons/persons-list.test.ts`: excludes archived rows; excludes another user's rows; order follows `localeCompare` for `ar` and `en`; failed load exposes the error and `retry` refetches successfully.

### Implementation for User Story 2

- [x] T035 [P] [US2] Create `src/features/persons/search.ts`: `normalizeForSearch(text)` (trim, lowercase, strip `ً-ْ` and `ـ`, `أ إ آ → ا`, `ة → ه`, `ى → ي`, `٠–٩`/`۰–۹` → ASCII) and `matchesSearch(name, query)` (normalized contains), research R11.
- [x] T036 [P] [US2] Create `src/design-system/SearchInput.tsx` per DESIGN.md §20: `surface`, radius `md`, subtle elevation, no border; Lucide `Search` at the start (not mirrored); localized placeholder via props; clear action with accessible label when non-empty; family focus ring. No filter action slot (DA1).
- [x] T037 [US2] Extend `src/app/(app)/(tabs)/persons.tsx`: `SearchInput` (placeholder `persons:searchPlaceholder` = `ابحث بالاسم...`) between header and section header, filtering via `matchesSearch`; loading → inline activity indicator in place of the grouped surface; load error → message + retry `Button` (no auto-retry); no persons → `EmptyState` with add action (section header and footnote hidden); no matches → `EmptyState` no-results content with clear-search action.
- [x] T038 [US2] Add US2 keys to `src/i18n/locales/{ar,en}/persons.json`: `searchPlaceholder` (`ابحث بالاسم...`), `searchClear`, `empty.title`, `empty.body`, `empty.action`, `noResults.title`, `noResults.action`, `loadFailed`, `retry`.

**Checkpoint**: US1 + US2 work together; RLS isolation (US2 scenario 6) is proven by T025 when run in T066.

---

## Phase 5: User Story 3 - View a person's details (Priority: P2)

**Goal**: Tapping a person opens Person Details: name + phone header, derived balance summary,
history section with empty state.

**Independent Test**: Tap a person → matches `person_details_canonical` minus the unbuilt items:
back arrow points right in Arabic; name title, phone subtitle (LTR) if saved; `صافي الحساب`
`0 ج.م` `خالص`; `سجل المعاملات المشتركة` + empty state; no record-transaction CTA, call action, or
notes card; no bottom bar.

### Tests for User Story 3

- [x] T039 [P] [US3] Mocked integration test `tests/integration/persons/persons-detail.test.ts`: `getPerson` returns active and archived own rows; foreign or missing id → `not_found`; `usePerson` gives `balanceMinor === 0`, `status === 'settled'`, empty `transactions` (no mock rows).

### Implementation for User Story 3

- [x] T040 [US3] Add `getPerson(id)` (own row by id, active or archived; 0 rows → `not_found`) to `src/services/persons/personsRepository.ts`.
- [x] T041 [US3] Add `usePerson(id)` to `src/features/persons/usePersons.ts`: query `['persons','detail',id]` plus `deriveBalance(personTransactions(id))` and `transactions` (same list).
- [x] T042 [P] [US3] Create `src/design-system/BalanceSummary.tsx` per DESIGN.md §17: `surface`, radius `lg`, padding `space5`, subtle elevation, no border, no decorative blob; start-edge label `common:balance.summaryTitle`; centered large `formatAmount` number (amount large, `received`/`paid`/`textMuted` by status, tabular digits) with smaller muted currency label on the same baseline after it; centered `Badge` `size="summary"` with `balance.summary.*` below; amount not repeated in the badge.
- [x] T043 [US3] Create `src/app/(app)/person/[id]/index.tsx`: `AppHeader` detail variant (circular back action with localized label, title = name, `subtitle` = phone with LTR digits when saved, omitted otherwise); `BalanceSummary` (currency from `useAuth().profile.currency` → `common:currency.<code>`, falling back to the code); history section header `persons:history.title` (`سجل المعاملات المشتركة`) with `EmptyState` (`persons:history.empty.*`) while `transactions` is empty; loading / error / `not_found` (localized message, back to list); no BottomNavigation; no record-transaction CTA, call action, relationship text, or notes card.
- [x] T044 [US3] In `src/app/(app)/(tabs)/persons.tsx` make each `PersonRow` navigate to `/person/[id]`; row `accessibilityLabel` = name + amount + status label.
- [x] T045 [US3] Add US3 keys to `src/i18n/locales/{ar,en}/persons.json`: `details.back`, `history.title` (`سجل المعاملات المشتركة`), `history.empty.title`, `history.empty.body`, `errors.notFound`.

**Checkpoint**: list → details → back works; balance is derived (`0`/`خالص`).

---

## Phase 6: User Story 4 - Edit a person (Priority: P2)

**Goal**: Correct a person's name or phone from the header edit action using the same form.

**Independent Test**: Person Details → header edit icon → form titled `تعديل بيانات الشخص`,
pre-filled → change name, clear phone → save → new name in details and list, phone gone; closing
without saving changes nothing.

### Tests for User Story 4

- [x] T046 [P] [US4] Mocked integration test `tests/integration/persons/persons-update.test.ts`: valid update changes the row and invalidates `['persons','list']` and `['persons','detail',id]`; clearing phone stores `null`; empty name rejected by schema; archived or foreign row → `not_found`.

### Implementation for User Story 4

- [x] T047 [US4] Add `updatePerson(id, input)` (`.update({ name, phone }).eq('id', id).is('archived_at', null).select().single()`; 0 rows → `not_found`) to `src/services/persons/personsRepository.ts`.
- [x] T048 [US4] Extend `useSavePerson(id?)` in `src/features/persons/usePersons.ts` with the update path (same key, invalidate `['persons']`); `not_found` → `errors.notFound` then navigate to the list.
- [x] T049 [US4] Create `src/app/(app)/person/[id]/edit.tsx`: `AppHeader` form variant (close, title `persons:form.editTitle` = `تعديل بيانات الشخص`, `trailingCaption` `persons:form.context`) + `PersonForm` pre-filled from `usePerson(id)`; no BottomNavigation.
- [x] T050 [US4] In `src/app/(app)/person/[id]/index.tsx` add the header `trailing` circular icon action (Lucide `Pencil`, label `persons:details.edit`) → `/person/[id]/edit`; show the save `Toast` on details after returning.
- [x] T051 [US4] Add US4 keys to `src/i18n/locales/{ar,en}/persons.json`: `form.editTitle` (`تعديل بيانات الشخص`), `details.edit`.

**Checkpoint**: edits propagate to list and details without manual refresh (FR-014).

---

## Phase 7: User Story 5 - Delete (archive) a person (Priority: P3)

**Goal**: The bottom delete button archives the person (one-way) after confirmation.

**Independent Test**: Person Details → `حذف الشخص` (destructive-outline, bottom) → Cancel (nothing
changes) → again → Confirm → back on the list, person gone, toast; `getPerson` still resolves the
archived row.

### Tests for User Story 5

- [x] T052 [P] [US5] Mocked integration test `tests/integration/persons/persons-archive.test.ts`: archive sets `archivedAt` and removes the person from `['persons','list']`; `getPerson` still returns it (FR-021); archiving again or editing → `not_found`; the repository exports no delete/restore function.

### Implementation for User Story 5

- [x] T053 [US5] Add `archivePerson(id)` to `src/services/persons/personsRepository.ts`: `.update({ archived_at: new Date().toISOString() }).eq('id', id).is('archived_at', null).select('id')`; 0 rows → `not_found` (client time is fine: only null vs non-null matters, research R1).
- [x] T054 [US5] Add `useArchivePerson(id)` to `src/features/persons/usePersons.ts`: key `['persons','archive']`; success → invalidate `['persons']`, navigate to the Persons tab; errors mapped like save.
- [x] T055 [US5] In `src/app/(app)/person/[id]/index.tsx` add the delete action at the bottom of the screen after the history section (DA7): full-width shared `Button` `variant="destructive-outline"`, `persons:details.delete` (`حذف الشخص`), opening the shared `Dialog` (`persons:delete.title`, `persons:delete.body` — person leaves the list, existing records are kept, cannot be undone; `persons:delete.cancel`; destructive `persons:delete.confirm` with `confirmLoading`); on error keep the dialog with a localized message. In `src/app/(app)/(tabs)/persons.tsx` show `persons:toast.deleted` via `useMutationState` on `['persons','archive']`.
- [x] T056 [US5] Add US5 keys to `src/i18n/locales/{ar,en}/persons.json`: `details.delete` (`حذف الشخص`), `delete.title`, `delete.body`, `delete.cancel`, `delete.confirm`, `toast.deleted`.

**Checkpoint**: all five stories work against the mocked backend.

---

## Phase 8: Polish, Verification & Acceptance

**Purpose**: Cross-cutting checks, then gated real-backend and emulator verification.

- [x] T057 [P] Unit test `tests/unit/persons/i18nParity.test.ts`: `ar` and `en` `common.json` / `persons.json` have identical key sets and no empty values.
- [x] T058 [P] Hardcoded-copy and token audit of every file created/changed by this feature (`src/app/(app)/(tabs)/**`, `src/app/(app)/person/**`, `src/features/persons/**`, new/extended `src/design-system/*`): no user-facing literals, no raw hex/px from the exports, Lucide only, directional icons mirrored and non-directional not (FR-025, FR-026, FR-029). Fix findings in place.
- [x] T059 Authentication no-regression review: diff of `AppHeader.tsx`, `Button.tsx`, `TextInput.tsx` confirms every new prop is optional with the previous rendering as default; no auth screen file (`src/app/(auth)/**`, `src/app/(app)/account/**`) is modified; existing auth test suites unchanged and green.
- [x] T060 Export comparison review: each Persons screen against its export (`persons_list_canonical`, `person_details_canonical`, `add_edit_person`) using contracts/ui-screens.md — layout order, alignment, hierarchy, copy; approved deviations only (no DA1–DA5 items, two tabs, bottom delete button, token values, no blob). Record findings in `specs/002-persons/checklists/design-review.md`.
- [x] T061 Run `npm run typecheck`, `npm run lint`, `npm test`; all clean.
- [x] T062 DESIGN.md §54 checklist for Persons List, Person Details, Add/Edit Person, delete Dialog; append pass/fail per item to `specs/002-persons/checklists/design-review.md`.
- [x] T063 ⛔ GATED (explicit user approval required) Apply `0003_create_persons.sql` and `0004_persons_rls.sql` to the dev Supabase project; confirm table, checks, index, trigger and the three policies.
- [x] T064 ⛔ GATED (after T063) Run the Supabase security and performance advisors on the dev project; expect no new `persons` warning (quickstart §4); record results.
- [x] T065 ⛔ GATED (emulator, after T063) Authentication spot-check on `Nuqta_API_34`: Welcome, Sign In, Create Account and Account screens look and behave as before the extensions (T059).
- [x] T066 ⛔ GATED (explicit user approval required, after T063) Run `npm run test:integration`; contracts/rls-policies.md G1–G11 pass and the auth `profiles` suite still passes (quickstart §3).
- [x] T067 ⛔ GATED (emulator, after T063) Arabic RTL walkthrough, light then dark theme: quickstart §5 steps 1–10, 12, 13.
- [x] T068 ⛔ GATED (emulator, after T067) English LTR walkthrough (quickstart §5 step 11) with a temporary local `lng: 'en'` in `src/i18n/index.ts`, reverted afterwards.

---

## Phase 9: Scope revision 2026-10-21 — Stitch elements (DA1–DA6 revised)

**Purpose**: Build the export elements excluded on 2026-10-20 (spec.md §Clarifications Session
2026-10-21, research R17–R19, ui-screens.md). Only real stored or derived data; no new package;
0003/0004 untouched.

**Independent Test**: quickstart §5 steps 1–18; each screen side by side with its Stitch export.

### Data (relationship, notes)

- [x] T069 Create `supabase/migrations/0005_persons_relationship_notes.sql`: `alter table public.persons add column if not exists relationship text null` with named check `persons_relationship_check` (`relationship is null or (relationship = btrim(relationship) and char_length(relationship) between 1 and 50)`) and `add column if not exists notes text null` with `persons_notes_check` (same, 1–500); column comments; header comment (additive, 0003/0004 untouched, RLS unchanged). Written only — applying is T090.
- [x] T070 [P] `src/types/persons.ts`: add `relationship: string | null` and `notes: string | null` to `Person` and `PersonInput`.
- [x] T071 `src/features/persons/schemas.ts`: `relationship` (trim → empty ⇒ `null` → max 50, `form.relationshipTooLong`), `notes` (trim → empty ⇒ `null` → max 500, `form.notesTooLong`); export `PERSON_RELATIONSHIP_MAX_LENGTH`, `PERSON_NOTES_MAX_LENGTH`; `PersonFormValues` + defaults gain both strings.
- [x] T072 [P] Extend `tests/unit/persons/personSchema.test.ts`: relationship/notes trimmed, empty/whitespace → `null`, 50/500 accepted, 51/501 rejected with their keys, notes keep inner line breaks.
- [x] T073 `src/services/persons/personsRepository.ts`: `PERSON_COLUMNS` and `PersonRow` gain `relationship`, `notes`; `mapPersonRow`, `createPerson`, `updatePerson` write/read both.
- [x] T074 [P] `tests/helpers/fakePersonsBackend.ts`: store both columns; mirror the 0005 checks on insert and update.
- [x] T075 Extend `tests/integration/persons/persons-create.test.ts` and `persons-update.test.ts`: relationship + notes round-trip; clearing them stores `null`.
- [x] T076 [P] Add G12 to `tests/integration/persons/rls-isolation.test.ts` (over-long / padded relationship and notes rejected; valid values round-trip). Written only — running it is T091.

### List filter and search

- [x] T077 `src/features/persons/search.ts`: `BalanceFilter` type, `filterPersons(items, query, filter)` (name or relationship match AND status), `countByStatus(items)`; extend `tests/unit/persons/search.test.ts` (relationship match, each filter, combined, counts over all items).

### Shared components (optional props, defaults unchanged)

- [x] T078 [P] Create `src/design-system/FilterChips.tsx` per DESIGN.md §20 FilterChips / ui-screens.md.
- [x] T079 [P] Create `src/design-system/SegmentedControl.tsx` per DESIGN.md §13 (optional status dot per option).
- [x] T080 [P] Create `src/design-system/BottomSheet.tsx` per DESIGN.md §22 (`Modal` slide, scrim/back/close → `onClose`, `direction: i18n.dir()`, decorative handle, header icon + title + close, safe-area bottom).
- [x] T081 [P] Extend `src/design-system/SearchInput.tsx`: optional `onFilterPress` + `filterAccessibilityLabel` → `SlidersHorizontal` action at the end.
- [x] T082 [P] Extend `src/design-system/PersonRow.tsx`: optional `caption` line under the name (caption, `textMuted`, one line); included in the default accessibility label.
- [x] T083 [P] Extend `src/design-system/TextInput.tsx` grouped presentation for `multiline`: icon on the first line, min 2 lines, top-aligned, regular weight.
- [x] T084 Extend `src/design-system/BottomNavigation.tsx` (`comingSoon` tab: `textDisabled`, `accessibilityState.disabled`, hint) and `src/app/(app)/(tabs)/_layout.tsx` (all five tabs; unbuilt ones `comingSoon`, tap → `Toast` `common:nav.comingSoonToast` above the bar for 3 s via new `src/lib/useTimedFlag.ts`, which also exports `TOAST_MS` reused by `useMutationToast`).

### Screens and copy

- [x] T085 `src/app/(app)/(tabs)/persons.tsx`: relationship search + filter action + `FilterChips` (counts) + Persons filter `BottomSheet` (draft, Apply, Clear, Close) + row `caption`; no-results action clears search and filter; chips hidden when the user has no persons.
- [x] T086 `src/features/persons/PersonForm.tsx` + `src/app/(app)/person/[id]/edit.tsx`: relationship and notes grouped fields (order name, phone, relationship, notes); edit pre-fills them.
- [x] T087 `src/app/(app)/person/[id]/index.tsx` + new `src/features/persons/callPerson.ts`: subtitle `relationship • phone`; call `HeaderIconAction` (`Phone`) when a phone exists, failure → error `Toast` 3 s; notes card when notes exist (before the delete button).
- [x] T088 i18n `src/i18n/locales/{ar,en}/common.json` (`nav.transactions|occasions|settings|comingSoon|comingSoonToast`) and `persons.json` (`searchPlaceholder` with relationship, `noResults.action`, `filter.*`, `details.call|callFailed|notesTitle`, `form.relationship*|notes*`); parity test stays green.

### Verification

- [x] T089 `npm run typecheck`, `npm run lint`, `npm test`; prettier on changed files; hardcoded-copy/token audit of Phase 9 files; Auth no-regression (new props optional, no `(auth)`/`account` file changed); append a "Scope revision 2026-10-21" section to `specs/002-persons/checklists/design-review.md`.
- [x] T090 ⛔ GATED (explicit user approval required) Apply `0005_persons_relationship_notes.sql` to the dev project; confirm columns + checks; run advisors (no new `persons` warning).
- [x] T091 ⛔ GATED (explicit user approval required, after T090) `npm run test:integration` — G1–G12 + auth suite.
- [x] T092 ⛔ GATED (emulator, after T090) quickstart §5 steps 1–18 in Arabic light + dark, step 11 in English; compare Persons List, filter sheet, Person Details, Add/Edit Person side by side with `persons_list_canonical`, `filter_bottom_sheet_canonical`, `person_details_canonical`, `add_edit_person`; record in `checklists/design-review.md`.

**Checkpoint**: all Stitch Persons elements present with real data; T090–T092 need approval.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: after Setup — BLOCKS all user stories.
- **US1 (Phase 3)**: after Foundational.
- **US2 (Phase 4)**: after US1 (extends the list screen T031 and list query T027/T028).
- **US3 (Phase 5)**: after US1 (row navigation T044 edits T031).
- **US4 (Phase 6)**: after US3 (edit action on details T043) and US1 (`PersonForm` T029).
- **US5 (Phase 7)**: after US3 (delete button on details T043).
- **Polish (Phase 8)**: after all stories; T063 → T064, T065, T066, T067 → T068.
- **Scope revision (Phase 9)**: after Phase 8. T069–T074 first (data), T077 and T078–T084 in
  parallel, then T085–T088, then T089; T090 (gated) → T091, T092.

### User Story Dependencies

- US1 (P1): independent after Foundational — MVP.
- US2 (P1): builds on US1's list screen.
- US3 (P2): needs persons from US1; independent of US2.
- US4 (P2): needs US3's details screen.
- US5 (P3): needs US3's details screen; independent of US4.

### Within Each User Story

- Test first (failing), then repository → hook → components → screen → copy.
- Same-file sequences: `personsRepository.ts` T011 → T027 → T040 → T047 → T053;
  `usePersons.ts` T014 → T028 → T041 → T048 → T054; `persons.tsx` T031 → T037 → T044 → T055;
  `person/[id]/index.tsx` T043 → T050 → T055; `persons.json` T032 → T038 → T045 → T051 → T056.

### Parallel Opportunities

- Phase 1: T002, T003, T004 alongside T001.
- Phase 2: T005–T010, T012, T015–T020, T022, T023, T025 in parallel; T013 after T011+T012;
  T021 after T007+T015+T020; T024 after T023.
- Per story: the test task [P] alongside the story's [P] components (T035, T036, T042).
- US4 and US5 in parallel after US3, except their shared edits to `person/[id]/index.tsx` and
  `persons.json`.

---

## Parallel Example: Phase 2

```text
Task: "T016 Extend src/design-system/Button.tsx"
Task: "T017 Extend src/design-system/AppHeader.tsx"
Task: "T018 Extend src/design-system/TextInput.tsx"
Task: "T019 Create src/design-system/FormGroup.tsx"
Task: "T020 Create src/design-system/Badge.tsx"
Task: "T022 Create src/design-system/EmptyState.tsx"
Task: "T023 Create src/design-system/BottomNavigation.tsx"
```

## Parallel Example: User Story 2

```text
Task: "T033 Unit test tests/unit/persons/search.test.ts"
Task: "T034 Mocked integration test tests/integration/persons/persons-list.test.ts"
Task: "T035 Create src/features/persons/search.ts"
Task: "T036 Create src/design-system/SearchInput.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 → Phase 2 (includes the approved shared-component extensions).
2. Phase 3 US1 → **STOP and VALIDATE** with T026 and `npm test`.
3. Real-backend/emulator validation waits for the gated tasks (T063+).

### Incremental Delivery

1. US1 (add) → US2 (search/states) — the P1 slice.
2. US3 (details) → US4 (edit) — P2.
3. US5 (archive) — P3.
4. Phase 8: audits and reviews, then gated migration apply, advisors, auth spot-check, live RLS,
   Arabic/English walkthroughs.

---

## Notes

- **Deferred product decision D1** (plan.md): positive/negative Arabic balance wording stays as
  DESIGN.md writes it; resolve before the Transactions feature. Not a Persons blocker.
- Authentication spec/tasks and `001-authentication` deferred T040/T041/T042/T079 are not touched.
  Edits to Auth-era files are only the approved plan changes (T016–T018 opt-in props, T024 route
  move, T025 test config).
- No task performs a Git write; staging/committing/pushing/branching needs a separate explicit
  request (Constitution X).
