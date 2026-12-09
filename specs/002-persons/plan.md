# Implementation Plan: Persons

**Branch**: `feature/002-persons` (convention; not created — Git writes need explicit request) |
**Date**: 2026-10-20 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-persons/spec.md` (approved 2026-10-20, Q1–Q3
clarified; "Add transaction" CTA confirmed deferred to the Transactions feature).

## Summary

Signed-in users add, list, search, view, edit, and delete (archive) the persons they exchange money
with. One `persons` table with RLS owner isolation, a nullable `archived_at` that RLS makes one-way,
and an optional normalized phone. Balances are derived by one pure function from the person's
transactions; until the Transactions feature exists the transaction source is empty, so every
person shows `0` / `خالص` and an empty history — no stored balance, no mock data. Screens are
Persons List (new root tab), Person Details, and one shared Add/Edit form, built from existing and
DESIGN.md-defined shared components, Arabic RTL first, English LTR ready.

**Design alignment (2026-10-20)**: the Stitch exports for Persons List, Person Details and Add
Person are now the primary visual reference (research R16, `contracts/ui-screens.md`). This adds
shared-component extensions (AppHeader variants, Button icon/compact, TextInput grouped
presentation, new FormGroup) but no new behavior. Design decisions DA1–DA7 were approved the same
day (spec.md §Clarifications): exported filters, relationship, notes, row caption and call action
are not built; only Home + Persons tabs; delete is a `destructive-outline` Button at the bottom of
Person Details. `tasks.md` was regenerated from these final documents.

**Scope revision (2026-10-21)**: the Stitch exports became the approved functional reference.
DA1–DA6 are reversed (spec.md §Clarifications, Session 2026-10-21; research R17–R19): optional
`relationship` + `notes` columns via a new additive migration `0005` (0003/0004 are applied and
untouched); balance filter chips + a Persons filter sheet on new shared `FilterChips`,
`SegmentedControl` and `BottomSheet` components; relationship caption in `PersonRow`; relationship
in the details subtitle; notes card; call action via `Linking` (device dialer); all five tabs with
a coming-soon state for unbuilt ones. Still no new package. New tasks T069–T090 in `tasks.md`;
T001–T068 stay done. Applying `0005` is gated on separate user approval.

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2

**Primary Dependencies**: existing approved stack only — Expo Router, `@supabase/supabase-js`,
TanStack Query, React Hook Form, Zod, i18next/react-i18next, Lucide React Native. No new package.

**Storage**: Supabase Postgres — new `public.persons` table (+ `moddatetime` extension trigger).

**Testing**: Jest + `jest-expo` (`npm test`, mocked); Node Jest for live RLS
(`npm run test:integration`). RNTL remains deferred (ADR-020).

**Target Platform**: Android-first (emulator `Nuqta_API_34` for verification)

**Project Type**: mobile app (Expo Router), Supabase as backend

**Performance Goals**: list + search responsive with ~200 persons (SC-002); add-person flow under
20 s (SC-001)

**Constraints**: online only (no offline sync, Principle IX); RLS authoritative; money as integer
minor units; no hardcoded copy

**Scale/Scope**: 3 screens + 1 tab layout + 1 filter sheet, 10 new shared components, 6 extended,
1 table, 3 migrations (0005 additive, 2026-10-21)

No `NEEDS CLARIFICATION` remains; all planning unknowns are resolved in [research.md](research.md).

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

| Principle                      | Status | Evidence                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------ | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I Spec-Driven                  | ✅     | Spec approved + clarified; plan only; no code before tasks approval                                                                                                                                                                                                                                                                                       |
| II Simplicity/YAGNI            | ✅     | No new deps; no `TransactionRow`/transactions table ahead of their feature (R7, R8); no phone library (R5); no separate `PhoneInput` (R6); client-side search (R11); one-way archive via an RLS predicate, not a trigger (R2)                                                                                                                             |
| III Domain Correctness         | ✅     | Balance only from `deriveBalance` over integer minor units; nothing stored; unit-tested (R7, R15)                                                                                                                                                                                                                                                         |
| IV Security by Default         | ✅     | RLS on `persons`, owner via `auth.uid()` default + checks, no delete policy, archived rows immutable, DB check constraints; service role untouched (contracts/rls-policies.md)                                                                                                                                                                            |
| V Shared Design System         | ✅     | Reuses Dialog/Toast; extends shared AppHeader/Button/TextInput with optional props instead of Persons-only variants; new components are the DESIGN.md canonical ones (BottomNavigation, SearchInput, EmptyState, Badge, PersonRow, BalanceSummary) plus FormGroup (§10 grouped form surface, shared with Occasions); export values mapped to tokens (R16) |
| VI Arabic/RTL                  | ✅     | `ar` + `en` resources, `i18n.dir()` layout, mirrored chevrons, LTR phone, locale-aware amount formatting (R9)                                                                                                                                                                                                                                             |
| VII Test Critical Behavior     | ✅     | Balance, validation, search, error mapping, mutations, live RLS (R15)                                                                                                                                                                                                                                                                                     |
| VIII Responsibility Boundaries | ✅     | Screens → `features/persons` hooks → `services/persons` repository → Supabase; TanStack Query owns data; no Zustand needed                                                                                                                                                                                                                                |
| IX Scope Discipline            | ✅     | Only spec items; no restore, no extra contact fields, no record-transaction CTA                                                                                                                                                                                                                                                                           |
| X Agent Safety                 | ✅     | No Git writes; Authentication spec/tasks (incl. deferred T040/T041/T042/T079) untouched                                                                                                                                                                                                                                                                   |

**Touches to Authentication-owned code** (behavior unchanged, flagged for review):

1. `src/app/(app)/index.tsx` moves to `src/app/(app)/(tabs)/index.tsx` with the same content —
   the hand-off its own comment and `001-authentication/plan.md` (`(tabs)/` reserved) anticipate.
2. `jest.integration.config.js` `testMatch` gains the persons RLS suite.
3. Shared `TextInput` gains one optional LTR-digit prop (design-system, not auth).

Added by the design alignment — **approved 2026-10-20**, all optional props with unchanged
defaults, so Authentication screens stay visually and behaviorally unchanged:

4. Shared `AppHeader`: root/detail/form variants — `subtitle`, leading icon badge, trailing action
   slot and trailing caption, circular back/icon actions (DESIGN.md §27/§28/§32).
5. Shared `Button`: optional leading `icon` and `size: 'compact'`.
6. Shared `TextInput`: `grouped` presentation + optional `leadingIcon` (DESIGN.md §10 grouped
   form surface), in addition to change 3.

**Post-design re-check**: ✅ still passes — Phase 1 artifacts add no dependency, no stored
balance, no out-of-scope behavior.

**Re-check after the 2026-10-21 scope revision**: ✅ — II: no new dependency (`Linking` is React
Native; `BottomSheet` is a `Modal`); III: chip counts and filters read derived status only; IV:
new columns get DB check constraints, RLS unchanged and row-level, migration additive; V: chips,
segmented control and bottom sheet are DESIGN.md's canonical shared components, `SearchInput`,
`PersonRow`, `TextInput`, `BottomNavigation` extended with optional props (defaults unchanged);
IX: scope follows the user's revised decisions (spec §Clarifications 2026-10-21); X: `0005` is
written locally, applying it is a gated step.

## Project Structure

### Documentation (this feature)

```text
specs/002-persons/
├── spec.md
├── plan.md              # this file
├── research.md          # Phase 0 (R1–R15)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── rls-policies.md
│   ├── persons-service.md
│   └── ui-screens.md
├── checklists/requirements.md
└── tasks.md             # Phase 2 — /speckit-tasks, NOT created here
```

### Source Code (repository root)

```text
supabase/migrations/
├── 0003_create_persons.sql        # table, checks, index, moddatetime trigger (applied, frozen)
├── 0004_persons_rls.sql           # RLS + 3 policies, no delete policy (applied, frozen)
└── 0005_persons_relationship_notes.sql  # + relationship, notes (nullable, checked) — 2026-10-21

src/
├── app/(app)/
│   ├── (tabs)/
│   │   ├── _layout.tsx            # Tabs; tabBar = BottomNavigation
│   │   ├── index.tsx              # moved Home placeholder (unchanged content)
│   │   └── persons.tsx            # Persons List
│   └── person/
│       ├── new.tsx                # Add Person
│       └── [id]/
│           ├── index.tsx          # Person Details
│           └── edit.tsx           # Edit Person
├── design-system/
│   ├── BottomNavigation.tsx       # new
│   ├── SearchInput.tsx            # new
│   ├── EmptyState.tsx             # new
│   ├── Badge.tsx                  # new
│   ├── PersonRow.tsx              # new
│   ├── BalanceSummary.tsx         # new
│   ├── FormGroup.tsx              # new — grouped form surface (§10)
│   ├── FilterChips.tsx            # new 2026-10-21 (§20)
│   ├── SegmentedControl.tsx       # new 2026-10-21 (§13)
│   ├── BottomSheet.tsx            # new 2026-10-21 (§22)
│   ├── AppHeader.tsx              # + root/detail/form variant props
│   ├── Button.tsx                 # + optional icon, compact size
│   └── TextInput.tsx              # + LTR-digit prop, grouped presentation, leadingIcon, grouped multiline
├── features/persons/
│   ├── usePersons.ts              # list/detail queries, save/archive mutations, personTransactions seam
│   ├── search.ts                  # normalizeForSearch, matchesSearch, filterPersons, countByStatus
│   ├── callPerson.ts              # tel: via Linking (2026-10-21)
│   ├── schemas.ts                 # Zod personSchema (name, phone normalization)
│   └── PersonForm.tsx             # shared Add/Edit form
├── services/persons/
│   └── personsRepository.ts       # only Supabase access for persons
├── lib/
│   ├── balance.ts                 # deriveBalance
│   ├── money.ts                   # formatAmount
│   └── useTimedFlag.ts            # TOAST_MS + 3 s flag for screen-local toasts (tab coming-soon, call failed) — 2026-10-21
├── types/persons.ts               # Person, PersonInput (+ relationship, notes)
└── i18n/
    ├── index.ts                   # register `common`, `persons`
    └── locales/{ar,en}/{common,persons}.json

tests/
├── unit/persons/                  # schema, search, repository error mapping
├── unit/lib/                      # balance, money
├── integration/persons/
│   ├── persons-crud.test.ts       # mocked: create/list/update/archive, invalidation, not_found, save error
│   └── rls-isolation.test.ts      # live: contracts/rls-policies.md G1–G11
└── helpers/fakePersonsBackend.ts  # fake Supabase table for mocked suites
```

**Structure Decision**: same single Expo Router app and layering as `001-authentication`
(`specs/architecture.md`). Persons adds one feature folder, one repository, two pure libs, the
`(tabs)` group reserved by the auth plan, and the DESIGN.md shared components the screens need.

## Implementation notes for /speckit-tasks

- Order: migrations → types/schemas/libs (+ unit tests) → repository (+ error tests) → hooks
  (+ mocked integration) → shared components → tabs layout + Home move → screens → i18n →
  live RLS test → device walkthrough (quickstart §5).
- Applying migrations to the dev project and running live tests are separate steps that need the
  user's go-ahead (remote, outward-facing).
- `personTransactions()` carries a `ponytail:` comment: "always [] until Transactions feature;
  replace with its repository query".

## Deferred product decision (not a Persons blocker)

User decision 2026-10-20: keep the approved balance formula and DESIGN.md labels unchanged for
Persons; resolve the wording below **before the Transactions feature** (roadmap #4) is specified.

- **D1 (formerly O1) — Positive/negative balance wording.** DESIGN.md pairs `عنده` (PersonRow) and `ليك فلوس`
  (summary) with the positive/green family and `عليك` / `عليك فلوس` with negative/red. Under the
  authoritative formula, _positive_ means the user **received more** from the person than they
  paid. `specs/domain-model.md` already warns this wording can read the opposite way. Persons can
  only show the zero state (`خالص`), so nothing visible depends on it now; the plan implements
  DESIGN.md's pairing as written. It must be confirmed (or the copy corrected) before the
  Transactions feature makes non-zero balances reachable.

> **Resolved 2026-12-03 by `specs/005-transactions/spec.md` (Q1, R1, R3, FR-030)** — copy
> corrected: positive (user owes the person) = `عليك` / `عليك فلوس`, paid/red; negative (person
> owes the user) = `عنده` / `ليك فلوس`, received/green; chips in status order. Spec 005 is the
> current authority; DESIGN.md §5/§12/§16/§17/§27 updated the same day.

## Complexity Tracking

No constitution violations — section intentionally empty.
