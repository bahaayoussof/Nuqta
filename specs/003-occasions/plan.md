# Implementation Plan: Occasions

**Branch**: `feature/003-occasions` (convention; not created — Git writes need explicit request) |
**Date**: 2026-10-22 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/003-occasions/spec.md` (approved 2026-10-22; Q1 archive,
Q2 six fixed types, Q3 Occasion Details screen, type starts unselected; `/speckit-clarify` found no
further ambiguity).

## Summary

Signed-in users add, list (newest first), search, view, edit, and delete (archive) social
occasions — title, one of six fixed types, optional calendar date, optional notes. One
`occasions` table with owner-only RLS and one-way archive, the same proven pattern as `persons`.
Screens: Occasions List (the Occasions tab leaves its coming-soon state), Occasion Details, one
shared Add/Edit form. Built from the existing design system plus four canonical shared components
DESIGN.md already names but the app does not have yet (`OccasionRow`, `FormSelector`, `OptionList`,
`DatePickerSheet`). No Transactions functionality: linked-transaction counts and lists come from a
seam that returns real data (zero / empty) until Transactions exists. No new package (B1 = A).
`FormScreen` and `NotesCard` are extracted from Persons and used by both features (B2 = A).

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2

**Primary Dependencies**: existing approved stack only — Expo Router, `@supabase/supabase-js`,
TanStack Query, React Hook Form, Zod, i18next/react-i18next, Lucide React Native. No new package
(B1 = A, approved 2026-10-22).

**Storage**: Supabase Postgres — new `public.occasions` table (`moddatetime` already installed).

**Testing**: Jest + `jest-expo` (`npm test`, mocked); Node Jest for live RLS
(`npm run test:integration`). RNTL still deferred (ADR-020).

**Target Platform**: Android-first (emulator `Nuqta_API_34`)

**Project Type**: mobile app (Expo Router), Supabase backend

**Performance Goals**: list + search responsive with ~200 occasions (SC-002); add flow < 20 s
(SC-001)

**Constraints**: online only; RLS authoritative; dates as `YYYY-MM-DD` calendar days (no TZ);
Tajawal via tokens; no hardcoded copy; no edits to Authentication; Persons edits limited to the
approved B2 extraction (no visible/behavioral change)

**Scale/Scope**: 4 routes (+1 tab registration), 4 new shared components (+2 by extraction under
B2), 1 table, 2 migrations, 1 i18n namespace

No `NEEDS CLARIFICATION` remains; all planning unknowns are resolved in [research.md](research.md)
and B1/B2 are approved (§Review decisions).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Evidence |
|---|---|---|
| I Spec-Driven | ✅ | Spec approved + clarified; this is plan only; no tasks/code/migrations |
| II Simplicity/YAGNI | ✅ | No new dependency (R5-a); `text`+check not enum (R1); client search (R9); count seam instead of a premature transactions table (R8); Persons helpers imported, not copied (R11) |
| III Domain Correctness | ✅ | No money in this feature; counts derived, never stored (R8); no transaction is ever changed by archiving (FR-022) |
| IV Security by Default | ✅ | RLS owner-only, column-default ownership, no delete policy, archived rows immutable, DB checks mirror validation (contracts/rls-policies.md G1–G12); no service role |
| V Shared Design System | ✅ | Reuses AppHeader/Button/TextInput/SearchInput/FormGroup/EmptyState/Dialog/Toast/Badge/BottomSheet/BottomNavigation unchanged; new components are DESIGN.md §10/§15 canonical ones reused by Transactions; notes card + form layout extracted once and used by Persons and Occasions (B2 = A, no duplication) |
| VI Arabic/RTL | ✅ | `occasions` ar/en namespace; picker in app language not device language (R5); mirrored chevrons only; Latin-digit dates; mixed-script titles |
| VII Test Critical Behavior | ✅ | Validation, date math/format, type list parity, error mapping, mutation flows, live RLS (R17) |
| VIII Responsibility Boundaries | ✅ | Screens → `features/occasions` hooks → `services/occasions` repository → Supabase; TanStack Query only; design-system takes icons/copy as props |
| IX Scope Discipline | ✅ | No totals, no transaction linking, no restore/archived list, no custom types, no reminders |
| X Agent Safety | ✅ | No Git writes; migrations written locally, applying them is a gated step; Authentication untouched |

**Touches outside `features/occasions` / new files** (flagged for review):
1. `src/app/(app)/(tabs)/_layout.tsx` — register the `occasions` tab, drop it from the
   coming-soon list (FR-014, R13). Shared navigation shell; Home/Persons tabs unchanged.
2. `src/i18n/index.ts` — register the `occasions` namespace (shared bootstrap).
3. `jest.integration.config.js` — `testMatch` gains the occasions RLS suite.
4. **Approved (B2 = A)**: `src/features/persons/PersonForm.tsx` and
   `src/app/(app)/person/[id]/index.tsx` switch to the extracted `FormScreen` / `NotesCard` with
   no visual, behavioral, navigation or accessibility change (verified by existing Persons tests +
   emulator re-check).
5. `files/design/DESIGN.md` — documentation only (task T001a): Occasions screens, Occasion
   Details, and the new shared components, from `contracts/ui-screens.md`; Persons' documented
   appearance unchanged.

**Post-design re-check**: ✅ — Phase 1 artifacts add no dependency, no stored derived value, no
out-of-scope behavior; every rule in `data-model.md` has a DB check and an RLS guarantee.

## Review decisions (approved by the user 2026-10-22)

- **B1 = A — Date picker (research R5).** Shared `DatePickerSheet`: reusable calendar inside the
  existing `BottomSheet`, no new dependency, design-system tokens and Stitch styling, Arabic RTL /
  English LTR, week starts Saturday (ar) / Sunday (en), and a clear action so a previously chosen
  date can be removed (the date is optional). B1-b (native picker dependency) rejected.
- **B2 = A — Shared form layout + notes card (research R15).** Extract `FormScreen` and `NotesCard`
  into the design system and use them in both Persons and Occasions. Explicit approval for the
  minimal necessary changes to `PersonForm.tsx` and `person/[id]/index.tsx`; Persons appearance,
  behavior, navigation and accessibility must stay identical; no duplicated or competing layout.
  B2-b rejected.
- **Type icons approved (R3)**: `Cake`, `Gem`, `BookOpen`, `Baby`, `Gift`, `CalendarHeart`. The six
  approved types and existing localization conventions are preserved.

Still open for approval at implementation review (non-blocking): agent-written copy and English
type labels (`contracts/ui-screens.md` §Copy).

## Project Structure

### Documentation (this feature)

```text
specs/003-occasions/
├── spec.md
├── plan.md              # this file
├── research.md          # Phase 0 (R1–R17)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1 (emulator walkthrough §5)
├── contracts/
│   ├── rls-policies.md
│   ├── occasions-service.md
│   └── ui-screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 — /speckit-tasks, NOT created here
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0006_create_occasions.sql      # table, checks, index, moddatetime trigger
└── 0007_occasions_rls.sql         # RLS + 3 policies, no delete policy

src/
├── app/(app)/
│   ├── (tabs)/
│   │   ├── _layout.tsx            # + occasions tab, out of coming-soon (touch 1)
│   │   └── occasions.tsx          # Occasions List
│   └── occasion/
│       ├── new.tsx                # Add Occasion
│       └── [id]/
│           ├── index.tsx          # Occasion Details
│           └── edit.tsx           # Edit Occasion
├── design-system/
│   ├── OccasionRow.tsx            # new (R7)
│   ├── FormSelector.tsx           # new (R6, DESIGN.md §10)
│   ├── OptionList.tsx             # new (R6)
│   ├── DatePickerSheet.tsx        # new (R5, B1 = A)
│   ├── FormScreen.tsx             # new by extraction from PersonForm (R15, B2 = A)
│   └── NotesCard.tsx              # new by extraction from Person Details (R15, B2 = A)
├── features/occasions/
│   ├── useOccasions.ts            # queries, save/archive mutations, count seam
│   ├── schemas.ts                 # occasionSchema, form options
│   ├── search.ts                  # filterOccasions (title)
│   ├── occasionTypes.ts           # type → icon map
│   └── OccasionForm.tsx           # shared Add/Edit form (FormScreen + FormGroup)
├── services/occasions/
│   └── occasionsRepository.ts     # only Supabase access for occasions
├── lib/dates.ts                   # formatCalendarDate, todayIso, monthGrid
├── types/occasions.ts             # OCCASION_TYPES, Occasion, OccasionInput
└── i18n/
    ├── index.ts                   # + occasions namespace (touch 2)
    └── locales/{ar,en}/occasions.json

tests/
├── unit/occasions/                # schema, search, types↔i18n, repository errors, i18n parity
├── unit/lib/dates.test.ts
├── integration/occasions/
│   ├── occasions-{create,list,detail,update,archive}.test.ts  # mocked flows (Persons layout)
│   └── rls-isolation.test.ts      # live G1–G12
└── helpers/fakeOccasionsBackend.ts

jest.integration.config.js         # + occasions RLS suite (touch 3)
```

**Structure Decision**: same single Expo Router app and layering as 001/002
(`specs/architecture.md`): one feature folder, one repository, one pure lib, DESIGN.md canonical
shared components, routes on the existing `(app)` stack and `(tabs)` group.

## Implementation notes for /speckit-tasks

- Order: DESIGN.md documentation (T001a) → migrations (written, not applied) → types/schemas/`dates.ts` (+ unit tests) → repository
  (+ error tests) → hooks (+ mocked integration) → shared components (FormSelector, OptionList,
  DatePickerSheet, OccasionRow, and B2 extraction) → routes + tab registration → i18n → gated: apply
  0006/0007 → live RLS → advisors → device walkthrough (quickstart §5).
- Applying migrations, running live tests and device runs are separate user-approved steps.
- `occasionTransactionCount()` carries `// ponytail: always 0 until the Transactions feature`.
- Transactions (004) will add `transactions.occasion_id` → `occasions(id)` and replace the seam.

## Complexity Tracking

No constitution violations — section intentionally empty.
