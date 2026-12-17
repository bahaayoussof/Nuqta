# Implementation Plan: Home Dashboard

**Branch**: `feature/008-home-dashboard` | **Date**: 2026-12-08 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/008-home-dashboard/spec.md` (clarified 2026-12-08, card direction corrected by the owner 2026-12-08)

## Summary

Replace the placeholder Home tab with a read-only dashboard: cash-flow summary card (received, paid, who-owes-whom net), two navigation-only buttons, a 4-month received/paid bar chart, and the 3 most recent transactions, plus a header account icon (the path to Account). Every number is a pure in-memory calculation over the existing active-transactions list that the Transactions tab already reads and caches. No new tables, queries, dependencies, writes or sync calls.

## Technical Context

**Language/Version**: TypeScript (strict), React Native 0.86 / Expo (CNG), Hermes

**Primary Dependencies** (all already installed): expo-router (tabs), @tanstack/react-query v5, react-i18next / i18next, lucide-react-native. `react-native-svg` is available but not needed (research R6).

**Storage**: existing per-account local store (004/005), read only through `listActiveTransactions()`. No change.

**Testing**: Jest (`jest-expo`) unit tests under `tests/unit/`; no snapshot/visual tests.

**Target Platform**: Android phone (reference: NE2215), Arabic RTL default, English LTR, light/dark.

**Project Type**: mobile app (single Expo project, `src/`).

**Performance Goals**: real figures within 1 s of opening Home with ~2,000 transactions (SC-002); derivation is one O(n) pass over the already-cached list.

**Constraints**: offline-identical (local store); exact `bigint` money; no writes, no sync trigger; no hardcoded text.

**Scale/Scope**: one screen, 2 new shared components, 1 feature folder, 2 small lib helpers, 1 i18n namespace. Lists up to a few thousand transactions.

No NEEDS CLARIFICATION remain (research R1–R11). Two wording/format items are drafted for owner confirmation (R5, R7).

## Constitution Check

*GATE: checked before Phase 0 and re-checked after Phase 1 design. Both: PASS.*

| # | Principle | How this plan complies | Gate |
|---|---|---|---|
| I | Spec-Driven Development | Spec + clarify done; this plan; tasks next. The 2026-12-08 owner correction went back into the spec (FR-004, US1, Clarifications) before planning, not into code. | PASS |
| II | Simplicity / YAGNI | No new dependency, no new query, no new table; View bars instead of SVG; ScrollView for 3 rows; derivation in one hook with `useMemo`. | PASS |
| III | Domain Correctness First | Net derived from transactions, never stored; `bigint` sums (005 R9); exact `formatAmount`; compact format uses integer math; pure, unit-tested functions. | PASS |
| IV | Security by Default | No new data, no new server call; same RLS-scoped, per-account store. | PASS |
| V | Shared Design System | Reuses AppHeader/HeaderIconAction, Button, GroupedRow, TransactionRow, EmptyState, SyncStatusIndicator, tokens. New: `CashFlowSummary` (the summary card the spec calls for) and `MonthlyBars` (chart; nothing similar exists, so it is new, not a duplicate). `BalanceSummary` deliberately not reused (it is the person-balance card; spec FR-004). | PASS |
| VI | Arabic/RTL first | New `home` namespace ar/en; month names via Intl; Latin-digit locale numbers via existing `formatAmount`; row direction mirrors; no hardcoded strings. | PASS |
| VII | Test Critical Behavior | Unit tests for cash-flow direction semantics, exact totals, month window, compact amount, month names; no visual tests. | PASS |
| VIII | Responsibility Boundaries | Screen → `useDashboard` (feature hook) → `useTransactions` / TanStack Query → `transactionsRepository` → local store. Calculations in `src/features/home/cashFlow.ts` (pure), none in the screen or components. No Zustand. | PASS |
| IX | Scope Discipline | No notifications/search (FR-017); simple 4-month chart approved by DESIGN.md §25, not "advanced analytics". | PASS |
| X | Agent Safety | No Git write made or planned; branch created only by the specify hook. | PASS |

Post-design re-check (after data-model, contracts, quickstart): no change, all PASS. Complexity Tracking: empty.

## Project Structure

### Documentation (this feature)

```text
specs/008-home-dashboard/
├── plan.md              # this file
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   └── home-ui.md       # Phase 1: layer contracts, components, routes, i18n keys
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks, not created here)
```

### Source Code (repository root)

```text
src/
├── app/(app)/(tabs)/index.tsx        # REPLACE placeholder with the Home screen (layout only)
├── features/home/
│   ├── cashFlow.ts                   # NEW pure: summarizeCashFlow, monthlyTotals
│   └── useDashboard.ts               # NEW hook over useTransactions()
├── design-system/
│   ├── CashFlowSummary.tsx           # NEW shared summary card
│   └── MonthlyBars.tsx               # NEW shared bar chart
├── lib/
│   ├── money.ts                      # ADD formatCompactAmount
│   └── dates.ts                      # ADD formatMonthName
└── i18n/
    ├── index.ts                      # REGISTER `home` namespace
    └── locales/{ar,en}/home.json     # NEW

tests/unit/
├── home/cashFlow.test.ts             # NEW
└── lib/{money,dates}.test.ts         # EXTEND
```

Unchanged: repository, query keys, store, sync, tabs layout (Home is already the `index` tab), DESIGN.md §16 person-balance components and copy.

**Structure Decision**: existing single Expo project. Feature logic lives in `src/features/home/` like the other features; shared visuals in `src/design-system/`; routes in `src/app/`.

## Decisions for the owner to confirm

1. **English card title** (R7): **CONFIRMED by the owner 2026-12-08: "Net in occasions"** (replaces the draft "Occasions overall"; overrides the draft in research R7 and contracts/home-ui.md §6 `card.title`). English labels kept as drafted: "You're owed in occasions" / "You owe in occasions" / "Nothing owed in occasions". The title avoids "balance" on purpose.
2. **Compact chart numbers** (R5): **CONFIRMED by the owner 2026-12-08, as drafted**: `750`, `3.2k`, `14k`, `1.5M`: one decimal, half-up, trailing `.0` dropped, the same `k`/`M` in Arabic and English (as in the export), Latin digits. Alternatives (Arabic `ألف`/`مليون`, full numbers) rejected.
3. **Net amount without a sign** (spec FR-004): color + label carry the direction, so no `+`/`−` (the export's `+` is not copied).
4. **Chart drawn with plain Views, not SVG** (R6).
5. **Two new shared components**: the summary card the spec calls for, and the chart (`MonthlyBars`). The chart has no existing equivalent, so it is new, not a duplicate.
6. **Greeting** `أهلاً بيك` (DESIGN.md §25) rather than the export's `أهلاً بك`; other English copy drafted in contracts/home-ui.md §6.
7. **Header icons**: `BookOpen` as the screen icon (closest to the export's `book_2`), `UserRound` for the account action.
8. **Empty recent section**: `EmptyState` with no button (the record button is already on screen).
9. **Arabic card title** (owner, final 2026-12-08): `home:card.title` stays **صافي الحساب**, exactly as the export. English stays "Net in occasions". The line under the amount is the direction label (`ليك في المناسبات` green / `عليك في المناسبات` red / settled with no number).
10. **Home visuals matched to the export** (owner, 2026-12-08, `specs/design/exports/home_screen/code.html`): summary card divider between the net headline and the tiles (`border-b border-slate-100` inside `p-4` → `divider` token, 16px from the card edges); tiles on the neutral surface with the label on top and the bold amount under it at the start edge, and the color only in a 24px circle at the end edge (series tint behind a series-colored arrow, up/red for paid, down/green for received); chart at the export's sizes (`h-40` plot, `h-28` bar box, `w-3` bars, `gap-1.5`, `rounded-t-md`, `#10b981` / `#ef4444`, value `text-[10px]` above, month `text-xs font-bold` below with the peak month darker, card `rounded-3xl p-4 space-y-3`).

## Complexity Tracking

No violations; nothing to justify.
