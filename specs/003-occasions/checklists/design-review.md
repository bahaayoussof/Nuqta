# Design Review: Occasions (003)

Evidence log for the code-level and (later, gated) device checks of `tasks.md`.

## Persons regression (T020, B2 = A extraction) — 2026-10-22

Scope: T018 `FormScreen` extracted from `src/features/persons/PersonForm.tsx`; T019 `NotesCard`
extracted from `src/app/(app)/person/[id]/index.tsx`.

| Check                           | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test` (all suites)         | 41 passed / 2 skipped suites; 282 passed / 15 skipped tests. Every `tests/unit/persons/*` and `tests/integration/persons/*` suite passes, none modified.                                                                                                                                                                                                                                                                                                                                |
| `npm run typecheck`             | exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `npm run lint`                  | exit 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `PersonForm.tsx` diff           | Only the swap: inline `KeyboardAvoidingView` / `ScrollView` / identity header / info note / pinned footer and their styles removed; `<FormScreen identityIcon={User} identityCaption={t('form.identityCaption')} note={t('form.balanceNote')} saveLabel={t('form.save')} onSave={handleSubmit(onSubmit)} pending errorText>` wraps the unchanged `FormGroup`. The four `Controller` fields are byte-identical apart from one less indentation level. Same keys, same order, same props. |
| `person/[id]/index.tsx` diff    | Only the swap: inline notes `FormGroup` → `<NotesCard title={t('details.notesTitle')} text={person.notes} />` in the same place; removed the now-unused `notes*` styles and `NotebookText` / `FormGroup` / `icon` imports.                                                                                                                                                                                                                                                              |
| `FormScreen` vs old inline code | Same structure, tokens and styles (copied verbatim): `behavior="padding"`, `keyboardVerticalOffset={-insets.bottom}` + bug-030 comment, `keyboardShouldPersistTaps="handled"`, identity hidden from accessibility, error `accessibilityRole="alert"` only when not pending, primary `Button` with `Check` + `loading`.                                                                                                                                                                  |
| `NotesCard` vs old inline code  | Same `FormGroup` surface, `NotebookText` size/colour, header-role title with the old `sectionTitle` style values, body text style, `alignItems: 'flex-start'` comment kept.                                                                                                                                                                                                                                                                                                             |

Not verified here (gated, T049): rendered Persons screens on the emulator (Add/Edit keyboard lift,
Details notes card, TalkBack labels).

## Copy / RTL / token audit (T041) — 2026-10-22

Scope: every new or changed Occasions file — `src/app/(app)/(tabs)/{occasions,_layout}.tsx`,
`src/app/(app)/occasion/**`, `src/features/occasions/**`, design-system `FormScreen`, `NotesCard`,
`FormSelector`, `OptionList`, `DatePickerSheet`, `OccasionRow`. Code-level only (no rendered screen).

| Check                                 | Result                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ar/en parity                          | `tests/unit/occasions/i18nParity.test.ts` passes: identical base keys, plural forms ar 6 / en one+other (+ explicit zero), no empty value.                                                                                                                                                                              |
| Every `t()` key exists                | All literal keys and the computed ones (`types.<type>`, `errors.*`, `loadFailed`, `retry`, `details.backToList`, schema messages) resolve in both `occasions.json` files.                                                                                                                                               |
| No hardcoded user-facing strings      | No JSX text literal in scope; design-system components take all copy as props. (Home tab `nuqta` placeholder is pre-existing, outside 003.)                                                                                                                                                                             |
| No raw hex / numeric style values     | None; only `flex`/`flexGrow`/`flexShrink` layout factors and token arithmetic.                                                                                                                                                                                                                                          |
| Every text style has `fontFamily`     | Yes — each `fontSize` style in scope pairs with `fontFamily` from tokens.                                                                                                                                                                                                                                               |
| Only back/chevrons mirror             | `FormSelector`, `OccasionRow`, `DatePickerSheet` pick `Chevron(s)Left/Right` from `i18n.dir()`; type icons, `X`, `Tag`, `CalendarDays`, `Pencil`, `Info`, `Plus`, `Check` never mirror.                                                                                                                                 |
| No `left`/`right` in screens          | None. `FormSelector` value `textAlign` derives from `i18n.dir()` (same as grouped `TextInput`).                                                                                                                                                                                                                         |
| Design system imports no feature code | Yes; only `@/lib/dates` (pure lib, precedent `PersonRow` → `@/lib/money`).                                                                                                                                                                                                                                              |
| Accessibility                         | `FormSelector` button, label + value/placeholder, hint `form.selectHint`, ≥ 44 dp; `OptionList` radiogroup / radio + selected; `OccasionRow` label title, `type • date`, count; calendar day buttons with full date + selected; nav buttons labelled, 32 dp + `hitSlop` 8 = 48 dp; day cells 44 dp; weekday row hidden. |
| DESIGN.md consistency                 | §10/§16/§22/§33/§34 structure matches the code (header actions, section header, footnote, type never preselected, empty date, `info` badge, notes card, bottom delete, no balance / BottomNavigation on pushed screens).                                                                                                |

**Finding fixed:** calendar "today" was only a visual ring; `contracts/ui-screens.md` requires the
today state to be announced. `DatePickerSheet` gained a required `todayLabel` prop (appended to
today's accessibility label); new key `date.today` (`اليوم` / `Today`).

## Checks (T042) — 2026-10-22

| Check                                                           | Result                                                                                                                                                                                                                                                            |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                                             | exit 0                                                                                                                                                                                                                                                            |
| `npm run lint`                                                  | exit 0                                                                                                                                                                                                                                                            |
| `npm test` (all auth + persons + occasions)                     | 46 passed / 2 skipped suites; 310 passed / 15 skipped tests (skipped = live RLS suites, no env), 0 failed                                                                                                                                                         |
| Tests typecheck (scratch tsconfig incl. occasions tests + fake) | exit 0                                                                                                                                                                                                                                                            |
| `prettier --check` on changed files                             | clean, except `files/design/DESIGN.md`: all reported differences are in pre-existing sections (HEAD version fails the same check); the 003 additions are clean. Untouched auth/common/persons JSON files also warn (pre-existing line endings) — not reformatted. |
| Authentication untouched                                        | `git diff --stat`: no file under `src/app/(auth)`, `src/features/auth`, `src/services/auth`, `supabase/functions` or `tests/**/auth`. All auth suites pass.                                                                                                       |
| Persons after B2                                                | Only `PersonForm.tsx` + `person/[id]/index.tsx` changed (swap only, see §Persons regression); all persons suites pass. Rendered check still gated (T049).                                                                                                         |

## Migrations applied to DEV (T043) — 2026-10-22

Project: `Nuqta` (`ACTIVE_HEALTHY`, eu-west-1) — the ref in the Git-ignored `.env`; the only other
org projects (EventPay, No2oot) are unrelated and inactive. There is no separate production project.

| Check                | Result                                                                                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pre-check            | No `occasions` table/index/trigger/policy; migration history 0003–0005 only; `moddatetime` in `extensions`                                                                                                                                            |
| SQL review           | 0006: `create table if not exists`, index, trigger, comment. 0007: enable RLS + 3 policies, no delete policy. No `drop`/`alter` of existing objects. Matches `data-model.md` + `contracts/rls-policies.md`. Applied byte-identical to the repo files. |
| Applied              | `0006_create_occasions` → version `20261022104835`; `0007_occasions_rls` → `20261022104852` (MCP `apply_migration`)                                                                                                                                   |
| Columns / defaults   | `id uuid gen_random_uuid()`, `user_id uuid not null auth.uid()`, `title`/`type text not null`, `occasion_date date null`, `notes text null`, `archived_at timestamptz null`, `created_at`/`updated_at timestamptz not null now()`                     |
| Constraints          | PK; `occasions_title_check` (btrim, 1–100); `occasions_type_check` (six keys); `occasions_notes_check` (null or btrim 1–500); FK `profiles(id) on delete cascade`                                                                                     |
| Index / trigger      | `occasions_user_id_idx (user_id)`; `occasions_set_updated_at` BEFORE UPDATE → `extensions.moddatetime(updated_at)`                                                                                                                                    |
| RLS                  | enabled (not forced); exactly `occasions_select_own`, `occasions_insert_own` (owner + `archived_at is null`), `occasions_update_own_active` (using owner + active, check owner); no delete policy — archive is one-way by policy                      |
| Grants               | Supabase defaults for anon/authenticated, identical to `persons` (RLS is the gate)                                                                                                                                                                    |
| Existing data intact | Before = after md5 of all `persons` rows (20, 15 archived), `profiles` (4), `auth.users` ids/updated_at (4), and the 7 pre-existing public policies; `occasions` has 0 rows                                                                           |

Not run: a rolled-back runtime check of archive/edit/delete as an authenticated user was declined by
the user. Runtime RLS behavior (G1–G12) is T044.

## Live RLS suite (T044) — 2026-10-22

`tests/integration/occasions/rls-isolation.test.ts`, run with `npm run test:integration` (Node
runner, Git-ignored `.env` + `.env.test.local`, publishable key only, no service role, test users
A and B only). Every row it creates is titled `RLS test …`, owned by A, and archived at the end.

| Suite                        | Result                                   |
| ---------------------------- | ---------------------------------------- |
| occasions (G1–G12, 11 tests) | 11 passed                                |
| persons (regression)         | 11 passed                                |
| auth profiles (regression)   | 4 passed                                 |
| Total                        | 3 suites, 26 passed, 0 failed, 0 skipped |

Guarantees verified live: G1 A sees only own rows (incl. archived); G2 B reads A's id → null; G3 B
update/archive → 0 rows, A's row unchanged; G4 B insert with A's `user_id` → 42501; G5 default
owner = A; G6 pre-archived insert → 42501; G7 move to B → 42501; G8 delete → 0 rows, row still
there; G9 archive ok, then edit and un-archive → 0 rows, still readable; G10 anonymous select →
none, insert → error; G11 empty / padded / 101-char title, 501-char notes → 23514; G12
`graduation` → 23514, missing type → 23502, all six types round-trip with `2025-07-12` + two-line
notes.

Records left (DEV): 12 occasions (all `RLS test …`, owner test user A, all archived); 7 persons from
the persons regression run (test user A, all archived). Pre-existing persons rows and all profiles:
md5 unchanged.

## Advisors (T045) — 2026-10-22

No finding for `occasions` (not even the fresh-table `unused_index` INFO). Pre-existing, unchanged
and not addressed (outside 003): security WARN `anon_` / `authenticated_security_definer_function_executable`
on `public.rls_auto_enable()` (Supabase's auto-enable-RLS event-trigger function, not from the repo),
WARN `auth_leaked_password_protection` off; performance WARN `auth_rls_initplan` ×4 on `profiles`
policies (0002 uses bare `auth.uid()`).

## Emulator walkthrough (T046–T049) — 2026-10-22/25

Device `Nuqta_API_34` (debug APK, fresh Metro, DEV project), test user A; original state restored at
the end (Arabic, light theme, signed in as A). The emulator was unstable (host had ~2.4 GB free RAM:
multi-minute stalls, one System UI ANR, one dev-tooling crash in `CxxInspectorPackagerConnection`,
one cold boot); timing artifacts were re-checked before judging anything a defect.

### T046 — Arabic RTL (quickstart §5 steps 1–13)

| Step   | Result                                                                                                                                                                                       |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Occasions tab navigates; header `سجل المناسبات` + `أضف مناسبة`; search without filter icon; empty state + add; Transactions/Settings still dimmed                                            |
| 2      | Add form per export; type placeholder (nothing preselected); date empty; no bottom bar                                                                                                       |
| 3      | Empty save → inline `اسم المناسبة مطلوب` + `اختر نوع المناسبة`; nothing saved                                                                                                                |
| 4      | `فرح إسلام`, wedding, 12 Jul 2025 → toast `تم حفظ المناسبة`; row cake icon, `زفاف / فرح • 12 يوليو 2025`, `لا معاملات`, chevron left; `إجمالي المناسبات (1)` / `مرتبة حسب الأحدث`; footnote  |
| 5      | Order فرح إسلام (12 Jul) → كتب كتاب كريم (15 Jun) → سبوع ندى (undated, caption type only)                                                                                                    |
| 6      | Second `فرح إسلام` → separate row, no warning                                                                                                                                                |
| 7      | Calendar: Arabic month names, Latin digits, Saturday first, today ringed, prev-year/prev-month on the right; reopen shows the selected day + `مسح التاريخ`; clear empties the date           |
| 8      | 101-char title → `اسم المناسبة طويل جدًا.`; 501-char notes → `الملاحظات طويلة جدًا.`; nothing saved                                                                                          |
| 9      | `اسلام` finds both `إسلام` rows; total stays unfiltered; nonsense → `لا توجد نتائج` + `مسح البحث`                                                                                            |
| 10     | Details: back arrow points right, title, subtitle `type • date`, Pencil, `المعاملات المرتبطة` + empty state, no balance card, delete at bottom, no bottom bar                                |
| 11     | Edit pre-filled (`تعديل المناسبة`, type check mark in sheet); → engagement, date cleared, two-line notes → Details + list updated without refresh; NotesCard shown; list re-sorted (undated) |
| 12     | Delete → Cancel keeps it; Confirm → list, row gone, toast `تم حذف المناسبة`                                                                                                                  |
| 13     | Airplane mode → inline `تعذّر الاتصال…`, values kept; online → exactly one `Offline test`                                                                                                    |
| States | Loading indicator, empty state, details load error + `إعادة المحاولة` → retry loads                                                                                                          |
| Types  | All six used and shown with their icons (Cake, Gem, BookOpen, Baby, Gift, CalendarHeart)                                                                                                     |
| Logs   | No i18next/Intl plural warning in `ReactNativeJS` logcat (only dev `Cannot connect to Expo CLI`)                                                                                             |

**Defect found and fixed:** after choosing from the type/date sheet, Android returned focus to the
still-focused title field and the keyboard popped up again over the form. `OccasionForm` now calls
`Keyboard.dismiss()` before opening a sheet. Verified on device (no keyboard after the sheet closes).

### T047 — Stitch comparison + DESIGN.md §54

Occasions List vs `occasions_list/screen.png`; Add/Edit vs `add_edit_occasion_unified_inputs/screen.png`;
Details vs the Person Details structure.

| Difference                                                                                                                                                     | Classification                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Tajawal font, token shadows/radii (export Cairo)                                                                                                               | approved token mapping                                                                  |
| Type label `زفاف / فرح` (export `زفاف`); `•` separator (export `▪`)                                                                                            | approved copy / contract                                                                |
| Real `لا معاملات` badge (export `3 معاملات`, `معاملة واحدة`)                                                                                                   | approved (real data only)                                                               |
| Dates always formatted (export `الأسبوع الماضي`)                                                                                                               | approved (R4)                                                                           |
| Icons Baby/Gift (export smiley/clock); tab icon PartyPopper (export sparkles)                                                                                  | approved (R3, §19)                                                                      |
| Type unselected placeholder; date empty; `*` on type label                                                                                                     | approved (FR-005a)                                                                      |
| Selector rows: export puts the icon in a rounded well with label+value stacked beside it; ours uses the grouped-TextInput row (label above, plain icon inline) | **decided 2026-10-25: export variant adopted** — see §FormSelector export variant below |
| Info note wraps to two lines (export one); pinned footer has the shared top divider                                                                            | token/metrics; shared `FormScreen` (Persons identical)                                  |

§54 checklist — Occasions List, Add/Edit Occasion, Occasion Details (Arabic RTL + English LTR, light +
dark): shared components reused ✓; no duplicate visual pattern ✓; tokens only, no arbitrary values ✓;
input family consistent ✓; badge radius 4 px ✓; row pattern consistent ✓; BottomNavigation only on the
list ✓; Arabic copy localized, zero hardcoded strings ✓ (SC-005); RTL/LTR correct ✓; dark mode
token-safe ✓; labels/touch targets ✓ (T041 + dump); loading/error/empty states ✓; destructive actions
use the shared destructive-outline + Dialog ✓.

### T048 — dark, English, user B

Dark: list, form (errors), type sheet, calendar, Details, delete Dialog readable, tokens only.
English (temporary `appLanguage = 'en'`, **reverted and verified**: `'ar'`, Arabic UI after restart):
all copy English, LTR, chevrons mirrored, calendar Sunday-first, `15 June 2025`, `No transactions`,
Arabic titles start-aligned. User B (signed in on device) sees the empty state — none of A's occasions.

### T049 — Persons regression after FormScreen/NotesCard

Arabic dark: list, Person Details (NotesCard `ملاحظات التواصل`, two lines), Edit Person pre-filled with
the footer lifted above the keyboard, delete Dialog. Arabic light: Person Details, Add Person with the
footer above the keyboard. English: Person Details (NotesCard LTR), Add Person. Same as the 2026-10-22
records in `specs/002-persons/checklists/design-review.md`; accessibility labels in the dump unchanged
(close, four field labels, save). No regression found.

### FormSelector export variant (user decision after T047) — 2026-10-25

Decision: the type and date selectors use the original Stitch layout from
`add_edit_occasion_unified_inputs` — rounded icon well (36 dp, radius `md`, `surfaceSubtle`, icon
`textSecondary`) at the start, label (caption, medium, muted) stacked over the value (body strong) or
placeholder (body, muted) and the error text, chevron at the end. Change is inside the shared
`src/design-system/FormSelector.tsx` only (props unchanged); `OccasionForm`, title/notes rows and
other screens untouched. DESIGN.md §10, `contracts/ui-screens.md`, research R6 updated.

Device check (`Nuqta_API_34`, Add Occasion):

| Case                 | Result                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Arabic light, empty  | Well on the right, label over placeholder, chevron left; matches the export                                                                 |
| Arabic light, errors | Empty save → error ring on the row + `اختر نوع المناسبة` under the placeholder, same treatment as the title row                             |
| Arabic light, values | `زفاف / فرح` (bold) after the type sheet; `25 أكتوبر 2026` after the calendar; error cleared                                                |
| Arabic dark          | Well `surfaceSubtle` visible on `surface`, text/icons readable, error ring red                                                              |
| English (LTR)        | Temporary `appLanguage = 'en'`, **reverted** (`'ar'`, checked with `git diff`): well on the left, chevron right-pointing, text left-aligned |

Defect found and fixed during the check: the first build stretched the text column with an explicit
`textAlign`, which put the Arabic label/value at the far (left) edge in RTL. Now the column uses
`alignItems: 'flex-start'` (same fix as `OccasionRow`). Checks after: tsc 0, eslint 0, jest 46 passed /
3 skipped suites, 310 passed / 26 skipped, prettier clean on `FormSelector.tsx`.

### Follow-up recorded (not in this feature) — lost save response

Observed during the emulator walkthrough on the unstable emulator: a save reached Supabase and was
stored, but the response did not reach the app, so the form showed the network error although the
record existed (a retry could then create a duplicate). This is the classic lost-response case of
an online-only client. Recorded as a future Offline-First / synchronization concern (idempotent
writes, e.g. a client-generated id or request key, and reconciliation on retry) under ADR-004 in
`specs/decisions.md`. Not implemented in 003 (online-first MVP, Constitution Principle IX).

### Test data left on DEV (test user A only)

Active: `فرح إسلام` (engagement, notes), `سبوع ندى`, `كتب كتاب كريم`. Archived: `فرح إسلام`
(wedding), `Offline test`, `Toast test`. Plus the 12 archived `RLS test …` rows from T044.
