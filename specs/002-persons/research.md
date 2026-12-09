# Research: Persons (002)

Phase 0 output for `plan.md`. Every decision below is grounded in `spec.md`, the constitution,
`specs/*.md`, ADRs, `files/design/DESIGN.md`, or the code already shipped by `001-authentication`.
No new runtime dependency is introduced.

---

## R1 — Table shape and archive marker

**Decision**: One `public.persons` table. Archive is a nullable `archived_at timestamptz`
(`null` = active). Name and phone are stored already normalized; the database repeats the client
validation as `check` constraints.

**Rationale**: `data-model.md` leaves "timestamp vs boolean" to planning (ADR-012). A timestamp
carries the same active/archived bit plus when it happened, at the same cost. DB checks keep
invalid rows out even if a client bypasses the app (Constitution IV).

**Alternatives**: `is_archived boolean` — same cost, less information. A separate
`archived_persons` table — two tables for one entity, rejected (Principle II).

## R2 — Ownership and RLS

**Decision**:

- `user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade`.
- RLS enabled. Policies, all scoped to `user_id = (select auth.uid())`:
  - **select own** — active and archived rows (archived names must still resolve, FR-021).
  - **insert own** — `with check` owner matches and `archived_at is null` (cannot create
    pre-archived rows).
  - **update own active** — `using (user_id = auth.uid() and archived_at is null)`,
    `with check (user_id = auth.uid())`. An archived row is no longer updatable, so archive is
    one-way at the database boundary (Q3) and an edit/archive on a person archived elsewhere
    affects 0 rows (spec edge case "archived from a stale screen").
  - **no delete policy** — clients can never physically delete a person (ADR-012). The only
    physical removal is account deletion: the existing `delete-account` Edge Function deletes
    `auth.users`, which cascades `profiles` → `persons` (ADR-016). Nothing in Authentication
    changes.
- `(select auth.uid())` form, per Supabase RLS performance guidance (evaluated once per query).

**Rationale**: Constitution IV and `specs/security.md` — authorization at the database boundary.
Enforcing one-way archive in the update policy costs one predicate and no trigger.

**Alternatives**: a trigger blocking `archived_at → null` — more code for the same guarantee.
`profiles`-style `id = auth.uid()` without `select` — works, but re-evaluated per row.

## R3 — `updated_at` maintenance

**Decision**: Supabase's bundled `moddatetime` extension trigger on `persons`.

**Rationale**: server clock, no client trust, no hand-written PL/pgSQL. Built into Supabase
Postgres — not an app dependency, so no ADR is needed.

**Alternatives**: client sends `updated_at` — client clock, can be skipped. Custom PL/pgSQL
function — more code than the extension.

## R4 — Name rules

**Decision**: trim; required; 1–100 characters after trim. DB check:
`name = btrim(name) and char_length(name) between 1 and 100`.

**Rationale**: spec FR-004 leaves the maximum to planning. 100 covers full Arabic four-part names
with room to spare and keeps rows bounded. Long names truncate in rows (one line, ellipsis) and
wrap on Person Details (spec edge case).

## R5 — Phone rules (Q2)

**Decision**:

- Optional. Empty after trim → stored as `null`.
- Normalization before validation: Arabic-Indic (`٠–٩`) and Extended Arabic-Indic (`۰–۹`) digits
  → ASCII; spaces, `-`, `(`, `)` removed.
- Valid form: optional leading `+`, then 7–15 digits (`^\+?[0-9]{7,15}$`; 15 = E.164 maximum).
  Same regex as a DB check.
- No uniqueness, no verification, no in-app dialing/messaging. Since 2026-10-21 (DA5 revised)
  the Person Details call action hands the stored number to the device dialer (R19).
- Displayed and typed left-to-right inside Arabic screens, so `+20 …` never reorders.

**Rationale**: the target audience types on Arabic keyboards that often emit Arabic-Indic digits;
rejecting them would fail valid input. Country-specific validation (Egypt-only) would wrongly
reject relatives abroad; a length + charset rule is enough to catch typos without a phone library
(Principle II, no new dependency).

**Alternatives**: `libphonenumber-js` — new dependency for formatting nobody asked for. Egypt-only
`01[0125]\d{8}` — rejects foreign numbers.

## R6 — Phone input component

**Decision**: no separate `PhoneInput` component. The phone field is the shared `TextInput` with
`keyboardType="phone-pad"`, `autoComplete="tel"`, `textContentType="telephoneNumber"`, plus one
new optional prop on the shared `TextInput` that keeps phone digits in left-to-right order. The prop
belongs to the family, so every input inherits the capability.

**Export alignment (2026-10-20)**: `add_edit_person` aligns the phone value to the start edge like
the name field (`text-right` in RTL) and places it in the grouped form surface with a leading
`Phone` icon. So the prop keeps digit order LTR (a leading `+` never jumps to the wrong side) while
alignment follows the screen direction; it is not a whole-field LTR flip. The grouped presentation
itself is R16.

**Rationale**: DESIGN.md §10 lists `PhoneInput` as a member of the one input family and
`design-system.md` marks it "(if needed)". The only behaviour difference is keyboard + direction,
which a prop covers; a second component would duplicate the family (Principle V).

## R7 — Derived balance before Transactions exists (Q1)

**Decision**:

- One pure function, `deriveBalance(transactions)`, in `src/lib/balance.ts`:
  `balanceMinor = Σ RECEIVED amountMinor − Σ PAID amountMinor` over integer minor units, plus a
  status `positive | negative | settled`.
- Persons hooks get a person's transactions from a single seam,
  `personTransactions(personId)`, which in this feature returns the empty list because no
  transactions table exists yet (it is created by the Transactions feature, roadmap #4).
  Balance is therefore always `deriveBalance([])` → `0`, `settled`. No table, no query, no sample
  rows, no stored balance.
- The Transactions feature replaces only that seam with its repository query; PersonRow, the
  balance summary, and `deriveBalance` stay as they are.
- The seam is marked with a `ponytail:` comment naming exactly that upgrade.

**Rationale**: spec Q1/FR-018a (real derived data only; zero/empty until Transactions) and
Constitution III (balances derived, deterministic, independently testable). Creating the
transactions table now would pull roadmap #4 into #2.

**Alternatives**: create an empty `transactions` table now — schema for another feature,
rejected (Principle IX). A `balance` column on `persons` — prohibited (Principle III).

## R8 — Transaction history area

**Decision**: Person Details renders the history section with the shared `EmptyState`
("no transactions yet") whenever the person's transaction list is empty — which, in this feature,
is always. `TransactionRow` is **not** built here; it is created by the Transactions feature
together with the Transaction type it renders, and plugs into the same section.

**Rationale**: a `TransactionRow` with no Transaction type and no data path would be speculative
code that cannot be exercised (Principle II). The spec's no-transactions scenarios are fully met by
the EmptyState.

**Export alignment (2026-10-20)**: `person_details_canonical` shows the history header as
`سجل المعاملات المشتركة` + a count badge + `مرتبة حسب الأحدث` above the TransactionRows. Persons
renders the section title with the `EmptyState`; the count badge and sort caption describe a list
that only exists with transactions, so they ship with `TransactionRow` in the Transactions
feature. The empty-history layout is not in the export.

## R9 — Money display

**Decision**: `src/lib/money.ts` `formatAmount(amountMinor, language)`:

- Absolute value (sign is carried by the badge label + color, DESIGN.md §16–17: "do not repeat the
  amount inside the badge").
- `Intl.NumberFormat` with the active language, grouping on, 0–2 fraction digits
  (EGP minor unit = 1/100), **Latin digits** in both languages, matching DESIGN.md's own examples
  (`1,000 ج.م`).
- Integer → display conversion only; no float arithmetic on money (`specs/data-model.md`).
- Currency label (Balance Summary only — `PersonRow` shows the number alone, per the export) is a
  separate, smaller text from translations keyed by profile currency
  (`EGP` → `ج.م` / `EGP`), per DESIGN.md §47; the profile currency comes from the existing
  `useAuth()` profile.

**Alternatives**: Arabic-Indic digits for Arabic — contradicts DESIGN.md examples. One combined
currency string from `Intl` (`style: 'currency'`) — cannot style the currency smaller.

## R10 — Balance labels and colors

**Decision**: Status → color family per DESIGN.md §5: `positive` → received (green),
`negative` → paid (red), `settled` → neutral (gray). Labels per DESIGN.md as written:
PersonRow `عنده` / `عليك` / `خالص` (§16), Balance Summary `ليك فلوس` / `عليك فلوس` / `خالص` (§17),
with English equivalents; `متعادل` never used. Only `settled`/`خالص` is reachable in this feature
(R7). Deferred product decision D1 (plan.md): the Arabic wording for positive/negative is kept as
DESIGN.md writes it and must be confirmed before the Transactions feature makes those states
reachable. Not a Persons blocker.

> **Superseded 2026-12-03 by `specs/005-transactions/spec.md` (Q1, R1, R3, FR-030)** — D1 is
> resolved there. Current authority: positive → paid/red with `عليك` / `عليك فلوس`; negative →
> received/green with `عنده` / `ليك فلوس`; settled unchanged. This R10 decision stays as history.

## R11 — Search and ordering

**Decision**: client-side over the already-loaded active list.

- Normalize both query and name: trim, lowercase, strip Arabic diacritics (tashkeel, tatweel),
  unify `أ إ آ → ا`, `ة → ه`, `ى → ي`, Arabic-Indic digits → ASCII. Match = normalized name
  contains normalized query — or, since 2026-10-21, normalized relationship contains it (export
  placeholder `ابحث بالاسم أو الصلة...`).
- Order: `localeCompare` by name using the active language.
- Balance filter (2026-10-21, DA1 revised): one screen-local value `'all' | BalanceStatus`,
  applied after search over each item's derived `status`. Chip counts come from the same derived
  statuses over all active persons (not narrowed by search, so the numbers stay stable while
  typing). No server filter: the status is derived client-side anyway (R7).

**Rationale**: SC-002 sizes the list at ~200 persons; a server round trip per keystroke adds
latency and code for no gain. Normalization is what makes Arabic "contains" search usable
(spec assumption leaves it to planning).

**Alternatives**: Postgres `ilike`/full-text — network per keystroke, no Arabic letter folding
without extra extensions.

## R12 — Navigation shell

**Decision**:

- New `src/app/(app)/(tabs)/` group — the location `001-authentication/plan.md` already reserved
  for root tabs. Its layout renders the shared `BottomNavigation` as the tab bar.
- Tabs registered by this feature: Home (the existing signed-in placeholder, moved unchanged from
  `(app)/index.tsx` to `(app)/(tabs)/index.tsx`, still the guard's `/(app)` target and still the
  way into Account) and Persons.
- **DA6 revised 2026-10-21**: `BottomNavigation` renders all five canonical tabs. The tab bar
  passes Transactions, Occasions and Settings as `comingSoon` tabs: no route, no screen, dimmed
  (`textDisabled`), `accessibilityState.disabled` + hint, tap → the shared `Toast`
  `common:nav.comingSoonToast` above the bar for 3 s (same duration as the Persons toasts). When a
  feature ships it registers its route and the tab leaves the coming-soon state. (Superseded:
  2026-10-20 "only built tabs".)
- Person Details and Add/Edit Person are pushed on the existing `(app)` stack, outside `(tabs)`,
  so the bottom bar is hidden on them (DESIGN.md §19).

**Rationale**: spec assumption leaves unbuilt-tab behavior to planning; hiding unbuilt tabs avoids
tabs that lead nowhere (same rule as the deferred "Add transaction" CTA). Moving the placeholder
is the hand-off its own comment anticipates ("Replaced once a real signed-in home/tabs group is
built"); its content and Auth behavior do not change.

## R13 — Feedback, loading, errors

**Decision**:

- Success: existing `Toast` (`تم حفظ الشخص` after save; a delete-success message after archive).
- Loading: inline activity indicator in the list area (DESIGN.md §43 "inline activity"); no
  skeleton component is introduced.
- Load error: localized message + `Button` retry, no auto-retry (same pattern as the session
  check).
- Save error: form keeps values, inline localized error, save button retries (DESIGN.md §43).
- Double submit: the save/confirm button is disabled and shows loading while the mutation is
  pending (existing `Button` loading state).
- Stale/archived target (`not_found`): localized message, navigate back to the list, invalidate
  the list.

## R14 — Remote state

**Decision**: TanStack Query owns persons data. Keys: `['persons', 'list']` (active persons) and
`['persons', 'detail', id]`. Create/update/archive invalidate both, so every screen reflects the
change without manual refresh (FR-014). Sign-out already clears the query cache
(`signOutAndClearCache`), so another account never sees cached persons. No Zustand state is
needed (search text is local component state).

## R15 — Testing approach

**Decision** (ADR-020, `specs/testing-strategy.md`):

- **Unit** (`npm test`): name/phone Zod schema, phone normalization, `deriveBalance`,
  `formatAmount`, search normalization + ordering, repository error mapping.
- **Mocked integration** (`npm test`): create / list / update / archive through query/mutation
  options against a fake Supabase client, including invalidation, `not_found` on archived target,
  and save-error preservation — the same options/observer style the auth tests use. React Native
  Testing Library stays deferred (not installed; ADR-020 adds it only when a rendered-screen check
  is required).
- **Live RLS** (`npm run test:integration`): `tests/integration/persons/rls-isolation.test.ts`
  with the existing two test accounts; added to `jest.integration.config.js` `testMatch`.
- **Manual device check** (quickstart): Arabic RTL + English LTR, light/dark, on the emulator.

## R16 — Aligning with the Stitch exports (2026-10-20)

**Decision**:

- `persons_list_canonical`, `person_details_canonical`, `add_edit_person` are the primary visual
  reference for these screens; DESIGN.md §10/§16/§17/§19/§20/§27/§28/§32 now record their layout
  (`contracts/ui-screens.md` has the screen-by-screen contract and an export → token table).
- Export values map to existing typed tokens; tokens win where they differ (DESIGN.md §2):
  Cairo → font token (`Tajawal` since 2026-10-21, DESIGN.md §8; was `Noto Sans`); export shadow (0 2 8, 4%) → `elevation1`; `font-mono` amounts →
  tabular digits; Material Symbols → Lucide.
- Shared components extended (each optional, defaults unchanged for auth screens): `AppHeader`
  root/detail/form variants (subtitle, leading icon badge, trailing actions/caption, circular
  actions); `Button` leading `icon` + `compact` size; `TextInput` `grouped` presentation +
  `leadingIcon`. New: `FormGroup` (grouped form surface, also used by the Occasion form export).
- Not adopted: the decorative blurred blob in the balance card (decoration; would need a blur
  dependency; color-only status).
- Exported items outside the original spec were decided 2026-10-20 (DA1–DA7) and **revised
  2026-10-21** (spec.md §Clarifications): filter chips + filter sheet, relationship, notes,
  relationship row caption, call action and the five-tab bar are built (R17–R19); delete stays a
  `destructive-outline` Button at the bottom of Person Details (DA7, not in the export). Edit
  title `تعديل بيانات الشخص`.
- Shared-component extensions approved 2026-10-20 with the constraint that Authentication screens
  stay visually and behaviorally unchanged — each extension is opt-in with current defaults.

**Rationale**: matches the approved visuals without adding unapproved behavior; extending shared
components keeps one component per purpose (Principle V) instead of Persons-only headers/inputs.

**Alternatives**: copy export values literally (raw px/hex, Cairo) — violates DESIGN.md §4 and the
token source order. Build Persons-specific header/form components — duplicates the shared family.

## R17 — Relationship and notes columns (2026-10-21)

**Decision**: two nullable `text` columns on `persons`, added by a new additive migration
`0005_persons_relationship_notes.sql` (`alter table … add column if not exists`, named check
constraints). `0003`/`0004` are already applied to DEV and are not edited.

- `relationship`: free text (user choice over a fixed list), trimmed, 1–50 chars, `null` = none.
- `notes`: free text, trimmed, 1–500 chars, inner line breaks kept, `null` = none.
- DB checks mirror the Zod rules (`= btrim(...)`, `char_length` range), same pattern as `name`.
  Postgres `btrim` strips only spaces, and the client trims all whitespace first, so every valid
  client value passes; a client bypassing the app cannot store padded or oversized text.
- RLS: unchanged. The three policies are row-level, so the new columns get the same owner
  isolation; G1–G11 still hold, and G12 adds the new check constraints to the live suite.
- Privacy (`specs/security.md` §Privacy, minimize data about non-consenting persons): both fields
  are optional, bounded, never required, never shared; stored only because the product now
  requires them (2026-10-21).

**Alternatives**: a fixed relationship enum — needs a selector component and an approved list,
rejected by the user. A JSON `extras` column — schema-less, unvalidated, rejected. Editing 0003 —
forbidden (already applied).

## R18 — Filter chips, SegmentedControl and BottomSheet (2026-10-21)

**Decision**:

- New shared components, all from DESIGN.md's canonical list: `FilterChips` (§20), `SegmentedControl`
  (§13), `BottomSheet` (§22). `SearchInput` gains an optional filter action
  (`onFilterPress` + label), default unchanged.
- `BottomSheet` = RN `Modal` (`transparent`, `animationType="slide"`), scrim press / back / close
  button all call `onClose`; sets `direction: i18n.dir()` itself (a Modal is its own native root,
  same as `Dialog`). No gesture/drag dependency: the handle is decorative (no
  `react-native-gesture-handler` bottom-sheet library — Principle II, no new dependency).
- Persons sheet content: section `حالة الرصيد` + `SegmentedControl` with the four options; actions
  Apply (commit + close) and Clear (draft → `all`, stays open). The sheet edits a draft copy of the
  screen's filter, so dismissal discards it.

**Alternatives**: `@gorhom/bottom-sheet` — new dependency (+ reanimated/gesture-handler setup) for
a static sheet. Reusing the chips inside the sheet instead of a `SegmentedControl` — diverges from
the Stitch sheet, which uses a segmented control for its first section.

## R19 — Call action (2026-10-21)

**Decision**: `Linking.openURL('tel:' + phone)` from React Native (no new dependency). The stored
phone is already normalized to `^\+?[0-9]{7,15}$`, so the URL needs no escaping. A rejected promise
(no dialer, e.g. tablet/emulator without telephony) shows a localized error Toast on Person
Details for 3 s. No `canOpenURL` pre-check: on Android 11+ it needs a manifest `<queries>` entry
and adds nothing over handling the rejection. `ACTION_DIAL` (opened by `tel:`) needs no
`CALL_PHONE` permission — the user confirms the call in the dialer.
