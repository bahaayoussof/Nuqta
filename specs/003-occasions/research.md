# Research: Occasions (003)

Phase 0 decisions for `plan.md`. Every planning unknown is resolved here. Format per decision:
Decision / Rationale / Alternatives considered. B1 (R5) and B2 (R15) and the R3 icons were approved
by the user on 2026-10-22 (`plan.md` §Review decisions).

Inputs: `spec.md` (Q1–Q3 + type-unselected clarification, 2026-10-22), constitution v1.1.0,
`specs/architecture.md`, `specs/data-model.md` §occasions, ADR-011/015/016, `files/design/DESIGN.md`
§10/§19/§20/§21/§23/§24/§28/§33/§34, Stitch `occasions_list`, `add_edit_occasion_unified_inputs`,
and the merged Persons code (`src/`, `supabase/migrations/0003–0005`).

---

## R1 — Table shape

**Decision**: one new table `public.occasions`: `id uuid pk default gen_random_uuid()`,
`user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade`,
`title text not null` (trimmed, 1–100), `type text not null` (one of R3's six keys, check
constraint), `occasion_date date null`, `notes text null` (trimmed, 1–500), `archived_at timestamptz
null`, `created_at`/`updated_at timestamptz not null default now()`; index on `user_id`;
`moddatetime` trigger for `updated_at` (extension already installed by `0003`). Two migrations,
same split as Persons: `0006_create_occasions.sql` (table) and `0007_occasions_rls.sql` (RLS).

**Rationale**: mirrors the applied, advisor-clean `persons` shape (ownership by column default,
checks at the DB boundary, archive marker, cascade only through account deletion — ADR-016). `date`
(not `timestamptz`) because an occasion has a calendar day, no time and no time zone (FR-006).

**Alternatives**: Postgres `enum` type for `type` — rejected: altering enums is awkward and a
`text` + check is what the project already uses; a single migration file — rejected for
consistency with 0003/0004 and simpler review.

## R2 — Authorization (RLS) and one-way archive

**Decision**: exactly the Persons policy set (`contracts/rls-policies.md`): select own (active and
archived, so future transactions resolve archived titles — FR-022), insert own with
`archived_at is null`, update own **active** rows only (archive is one-way, no edit of archived
rows), **no delete policy**. All use `(select auth.uid())`.

**Rationale**: Q1 = archive with Persons semantics; Constitution IV; the same pattern already passed
the live isolation suite and advisors.

**Alternatives**: a trigger forbidding un-archive — rejected, the RLS predicate already gives it;
a hard-delete policy — rejected by Q1.

## R3 — Occasion type keys, order and icons

**Decision**: stored keys (language-independent), in this display order:

| Key | ar | en | Lucide icon |
|---|---|---|---|
| `wedding` | زفاف / فرح | Wedding | `Cake` (export) |
| `engagement` | خطوبة | Engagement | `Gem` |
| `marriage_contract` | كتب كتاب / عقد قران | Marriage contract | `BookOpen` (export) |
| `newborn` | سبوع / عقيقة | Newborn celebration | `Baby` |
| `birthday` | عيد ميلاد | Birthday | `Gift` |
| `other` | أخرى | Other | `CalendarHeart` |

One constant array `OCCASION_TYPES` in `src/types/occasions.ts` drives the DB check list, the Zod
enum, the picker order, the icon map and the i18n parity test. Icons are non-directional and
decorative (the type name is always shown as text — FR-026). All six exist in the installed
`lucide-react-native`.

**Rationale**: Q2 (fixed six, no custom). The export uses cake for a wedding and a book for a
marriage contract; the export's smiley for `سبوع` and clock for a birthday carry no meaning, so
`Baby` and `Gift` replace them; `Cake` stays with wedding as exported. Icons approved by the user
2026-10-22. English labels are agent-written copy (approved at implementation review).

**Alternatives**: storing the Arabic label — rejected (language-dependent data); a lookup table —
rejected (YAGNI for a fixed list).

## R4 — Date representation and display

**Decision**: the app handles an occasion date only as the ISO string `YYYY-MM-DD` (exactly what
PostgREST returns for a `date` column) — never as a JS `Date` in local time, so no time-zone shift
can move the day. Display with `Intl.DateTimeFormat(language, { day: 'numeric', month: 'long',
year: 'numeric', numberingSystem: 'latn', timeZone: 'UTC' })` on `Date.UTC(y, m-1, d)` →
`12 يوليو 2025` / `12 July 2025` (Latin digits, as in the export and as `formatAmount` does,
research R9 of Persons). Pure helpers in `src/lib/dates.ts`: `formatCalendarDate`, `todayIso`,
`parseIsoDate`, `monthGrid` (R5). Future and past dates both allowed (spec Edge Cases).

**Rationale**: a calendar day is not an instant. Hermes Intl formatting is already used on device
for numbers; date output is verified on the emulator (quickstart §5).

**Alternatives**: storing `timestamptz` at midnight — rejected (TZ drift); a date library
(date-fns/dayjs) — rejected (new dependency for three helpers).

## R5 — Date selector — **approved 2026-10-22: B1 = A** (custom `DatePickerSheet`, no dependency; B1-b rejected)

React Native core has no date picker (Android `DatePickerAndroid` was removed), and none is
installed.

**Decision (recommended)**: no new dependency. A shared `DatePickerSheet` design-system component:
the shared `BottomSheet` with a month header (month + year label, previous/next month and
previous/next year icon buttons — chevrons mirror in RTL), a weekday row and a 7-column day grid
built from `View`/`Pressable`, today marked, the chosen day selected (`accessibilityState.selected`,
full localized date as label). Tapping a day applies it and closes; a neutral `مسح التاريخ` button
(shown when a date is set) clears it; close/back/scrim discard. Month and weekday names come from
`Intl.DateTimeFormat` in the app language, so the picker is Arabic + RTL even on an English device.
Week starts Saturday in Arabic, Sunday in English. Grid math is the pure `monthGrid` helper
(unit-tested). Reused by Transactions for its date selector (DESIGN.md §26).

**Rationale**: the user asked for no unnecessary dependency; app language is fixed independently
of the device, and a native dialog follows the device locale (English dialog inside an Arabic
app breaks Constitution VI); the sheet reuses `BottomSheet` + tokens, so it matches the design
system in both themes.

**Alternative (B1-b)**: `@react-native-community/datetimepicker` via `npx expo install` (SDK-bundled
version, Expo-maintained, native Android dialog, ~10 lines, accessible). Costs: one new native
dependency + new ADR + dev-client rebuild; the dialog's language, digits and direction follow the
**device** locale, not the app's, and its colors do not follow the app tokens. Choose this if a
native picker is preferred over full localization.

**Alternatives rejected**: three numeric text fields (error-prone, not the export's selector);
`react-native-calendars` (larger dependency, same need).

## R6 — Selector presentation (type and date)

**Decision**: a new shared `FormSelector` design-system component — the DESIGN.md §10 "FormSelector"
row of the grouped form surface: caption label (with `*` or `(اختياري)`), leading non-directional
icon well, value text (bold) or placeholder (muted) when nothing is chosen, a direction-aware
chevron at the end, error helper text under the value, `accessibilityRole="button"` with label +
value + hint. Same paddings/typography/focus-error treatment as the grouped `TextInput`; it lives
inside `FormGroup`. The type list opens in the shared `BottomSheet` with a new shared `OptionList`
(rows: icon, label, `Check` on the selected one, `accessibilityRole="radio"` + `selected`); tapping
a row applies and closes. Type starts unselected: placeholder `اختر نوع المناسبة` (FR-005a).
Row layout approved 2026-10-25 (after T047): the export's variant — rounded icon well at the start,
label stacked over the value beside it, chevron at the end (DESIGN.md §10).

**Rationale**: DESIGN.md §10/§34 require selectors in the same input family ("shared selectors",
no outlined cards). Transactions needs the same row for person/occasion/date (§26), so these are
canonical shared components, not Occasions-only ones.

**Alternatives**: a `TextInput` "pressable" mode — rejected (an input that is not editable is a
different control; mixing them complicates the shared TextInput); `SegmentedControl` for six long
labels — does not fit one row; `FilterChips` — chips are filters, not form values (§20).

## R7 — Occasion row

**Decision**: new shared `OccasionRow` (same row family as `PersonRow`, DESIGN.md §15/§16): start =
rounded `surfaceSubtle` icon well with the type icon; then title (body strong, one line, ellipsis)
over the caption `type • date` (caption, `textMuted`; date omitted when unset); end = shared `Badge`
tone `info` with the linked-transaction count, above a direction-aware chevron. Whole row one
pressable; pressed tint = `background` (Persons bug-027 lesson). Sits in `FormGroup`.

**Rationale**: matches `occasions_list`; `PersonRow` has different semantics (balance), so one
purpose = one component (Constitution V). Reuses `Badge` (`info` tone already exists).

## R8 — Linked-transaction count before Transactions exists

**Decision**: one seam `occasionTransactionCount(occasionId): number` in
`src/features/occasions/useOccasions.ts`, returning `0` with
`// ponytail: always 0 until the Transactions feature; replace with its count query`. Badge copy via
i18next plurals (`row.transactions`, Arabic zero/one/two/few/many/other): zero = `لا معاملات`,
one = `معاملة واحدة`, n = `{{count}} معاملات` (export wording). The zero label is chosen
explicitly in code (`count === 0` → `row.transactions_zero`), because i18next plurals need
`Intl.PluralRules`, which no screen has used on Hermes yet; non-zero counts (only reachable after
Transactions) use the plural lookup and get verified then. Details shows the shared EmptyState
in the linked-transactions section (FR-020a). Same approach as Persons' `personTransactions()`.

**Rationale**: spec FR-009/SC-007 (real data only, zero state now).

## R9 — List order, total and search

**Decision**: repository `listActiveOccasions()` orders server-side:
`.order('occasion_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending:
false })` with `archived_at is null` (FR-010). The section total `إجمالي المناسبات (n)` counts all
active occasions (not narrowed by search, as Persons chip counts). Search is client-side over the
loaded list, by title only, reusing `matchesSearch` from `src/features/persons/search.ts`
(imported, unchanged — cross-feature import has precedent: Persons imports `zodFormResolver` from
`features/auth/schemas`).

**Rationale**: ~200 rows (SC-002) fit in memory; same Arabic folding as Persons (FR-011).

**Alternatives**: server-side `ilike` — loses Arabic letter folding; moving `matchesSearch` to
`src/lib` — modifies a Persons file (out of bounds for this feature; can be a later refactor).

## R10 — Validation

**Decision**: Zod `occasionSchema` in `src/features/occasions/schemas.ts`: `title` trim, 1–100
(`OCCASION_TITLE_MAX_LENGTH = 100`, same as person name); `type` = `z.enum(OCCASION_TYPES)`, form
value `''` → `form.typeRequired`; `date` = `YYYY-MM-DD` string or `''` → `null`; `notes` trimmed
optional, ≤ 500, empty → `null` (local 5-line helper; Persons' `optionalText` is not exported and
is not modified). Uses `zodFormResolver` from `features/auth/schemas` like Persons. DB checks mirror
every rule (R1).

## R11 — Feature hooks and reuse of Persons helpers

**Decision**: `src/features/occasions/useOccasions.ts` mirrors `usePersons.ts`: keys
`['occasions', …]`, `occasionsMutationKeys.save/archive`, `useOccasions`, `useOccasion(id)`,
`useSaveOccasion(id?)` (on success `router.back()`), `useArchiveOccasion(id)` (on success
`router.dismissTo('/occasions')`), `occasionsErrorKey`. Imported **unchanged** from Persons:
`guardedMutate` (`usePersons.ts`), `useMutationToast` (`useMutationToast.ts`), `matchesSearch`;
from `src/lib`: `useTimedFlag`/`TOAST_MS`. Every occasions mutation invalidates `['occasions']`
only (Persons queries untouched).

**Rationale**: zero duplication of mutation guards/toast logic without editing Persons files.

## R12 — Repository and error mapping

**Decision**: `src/services/occasions/occasionsRepository.ts` (only Supabase access for occasions):
`listActiveOccasions`, `getOccasion` (active or archived), `createOccasion`, `updateOccasion`
(active only → `not_found` otherwise), `archiveOccasion` (one-way, `select('id')`, 0 rows →
`not_found`). Own `OccasionsRepositoryError` with the same closed set `network | not_found |
server_error` and the same classification rules as Persons (`status 0` → network, `PGRST116` →
not_found). No delete, no restore function.

**Rationale**: a Persons-named error class for occasions would mislead; the mapper is ~10 lines.
`// ponytail:` note: extract a shared repository-error helper when Transactions adds a third copy.

## R13 — Routes and the tab bar

**Decision**: `src/app/(app)/(tabs)/occasions.tsx` (list, root tab), `src/app/(app)/occasion/new.tsx`,
`occasion/[id]/index.tsx` (details), `occasion/[id]/edit.tsx` — pushed on the `(app)` stack, so no
BottomNavigation (DESIGN.md §19). In `src/app/(app)/(tabs)/_layout.tsx`: add
`occasions: 'occasions'` to the route→tab map, remove `'occasions'` from `comingSoonTabs`, add
`<Tabs.Screen name="occasions" />` (FR-014). That file is the shared navigation shell (DESIGN.md
§19: "a feature removes its tab from this state when it ships"), not a Persons screen; Persons
behavior is unchanged.

## R14 — Occasion Details composition

**Decision**: same structure as `person/[id]/index.tsx` (Q3): detail `AppHeader` (back, title,
subtitle `type • date`, `Pencil` edit action — hidden for archived), section title
`المعاملات المرتبطة` + shared EmptyState (no transactions), notes card when notes exist, full-width
`destructive-outline` `حذف المناسبة` at the bottom (hidden for archived) → shared `Dialog`. No
Balance Summary (occasions have no balance; totals are out of scope, FR-020a). Loading / error /
not-found states as Person Details (`errors.notFound` + "back to occasions").

## R15 — Shared layout pieces that today live inline in Persons — **approved 2026-10-22: B2 = A** (extract `FormScreen` + `NotesCard`, use in Persons and Occasions; minimal Persons changes explicitly approved; appearance, behavior, navigation, accessibility preserved; B2-b rejected)

Person Details renders its notes card inline (`FormGroup` + `NotebookText` title + text), and
`PersonForm` renders the identity header, the info note and the pinned save footer (with
`KeyboardAvoidingView` + inset offset, bug-030) inline. Occasions needs the same four pieces.

**Decision (recommended, B2-a)**: extract them once into shared design-system components —
`NotesCard` (title + icon + text) and `FormScreen` (KeyboardAvoidingView + scroll + identity header
+ info note + pinned footer with error text and primary save `Button`) — and switch `PersonForm`
and Person Details to them in the same change, with no visual or behavioral difference (device
re-check of Add/Edit/Details Person in quickstart §5). This is the only planned edit to Persons
code and needs explicit approval because the request said not to modify Persons.

**Alternative (B2-b)**: build the shared `NotesCard`/`FormScreen` and use them only in Occasions;
leave Persons' inline copies untouched and migrate them later on a `refactor/` branch. Persons
untouched now; two implementations of one pattern until then (Constitution V debt, tracked).

**Rejected**: copying the inline JSX into Occasions screens (duplicate pattern, Constitution V).

## R16 — Localization

**Decision**: new `occasions` namespace (`src/i18n/locales/{ar,en}/occasions.json`), registered in
`src/i18n/index.ts` (shared i18n bootstrap, one line per language + `ns`). Export copy is used
verbatim; agent-written copy (empty/no-results/errors/details/delete/zero badge/English) is listed
in `contracts/ui-screens.md` §Copy for approval. Typography: shared tokens only (`fontFamily` =
Tajawal for Arabic, DESIGN.md §8). Title and notes display in their own direction (mixed scripts).

## R17 — Testing

**Decision** (ADR-020: Jest + `jest-expo`; RNTL still deferred — no screen-render tests):
- unit: `occasionSchema` (title/type/date/notes rules, Arabic-Indic digits not relevant), `dates.ts`
  (`formatCalendarDate` ar/en, `monthGrid` incl. leap February and week start), type list ↔ i18n
  parity (every key has ar+en label and an icon), `occasions` namespace ar/en key parity, repository
  error mapping, search by title.
- mocked integration (fake backend `tests/helpers/fakeOccasionsBackend.ts`): create/list order
  (dated desc, undated last), update, archive (+ `not_found` on second archive), invalidation,
  save error keeps values (hook level), double-submit guard.
- live (`npm run test:integration`, Node runner): `tests/integration/occasions/rls-isolation.test.ts`
  = `contracts/rls-policies.md` G1–G12; `jest.integration.config.js` `testMatch` gains it.
- device: quickstart §5.
