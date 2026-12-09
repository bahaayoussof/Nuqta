---
description: 'Task list for 008 Home Dashboard'
---

# Tasks: Home Dashboard

**Input**: Design documents from `specs/008-home-dashboard/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/home-ui.md, quickstart.md

**Tests**: Unit tests only, where Constitution VII requires them (money, direction semantics, domain rules): the `cashFlow` helpers, `formatCompactAmount`, `formatMonthName` (research R11). No visual, snapshot or style tests.

**Organization**: Tasks are grouped by user story so each story can be implemented and checked on its own.

**Scope fence (plan Project Structure)**: only these files are touched:
`src/app/(app)/(tabs)/index.tsx`, `src/features/home/cashFlow.ts`, `src/features/home/useDashboard.ts`, `src/design-system/CashFlowSummary.tsx`, `src/design-system/MonthlyBars.tsx`, `src/lib/money.ts`, `src/lib/dates.ts`, `src/i18n/index.ts`, `src/i18n/locales/ar/home.json`, `src/i18n/locales/en/home.json`, `tests/unit/home/cashFlow.test.ts`, `tests/unit/lib/money.test.ts`, `tests/unit/lib/dates.test.ts`.
No new dependency. No change to the transactions repository, query keys, store, sync or `(tabs)/_layout.tsx`.

**Owner decisions (plan "Decisions" 1–2, confirmed 2026-12-08)**: English card title is **"Net in occasions"** (overrides the "Occasions overall" draft still shown in research R7 and contracts §6). Compact chart numbers as drafted: `750`, `3.2k`, `14k`, `1.5M`, Latin digits, `k`/`M` in both languages.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story the task belongs to (US1, US2, US3)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: the `home` i18n namespace every story's copy lives in.

- [x] T001 [P] Create `src/i18n/locales/ar/home.json` with the Arabic values from contracts/home-ui.md §6: `header.title` دفتر النقوط, `header.subtitle` الرئيسية, `header.account` الحساب, `greeting.named` أهلاً بيك، {{name}}, `greeting.plain` أهلاً بيك, `tagline` دفتر حي لمتابعة نقطة ومعاملات المناسبات, `card.title` صافي الحساب, `card.owedToUser` ليك في المناسبات, `card.userOwes` عليك في المناسبات, `card.settled` ملكش فلوس في المناسبات, `actions.record` سجّل معاملة, `actions.addPerson` ضيف شخص, `chart.title` معاملات آخر 4 شهور, `chart.subtitle` مقارنة شهرية بين الاستلام والدفع, `chart.pair` {{received}} / {{paid}}, `recent.title` آخر المعاملات, `recent.seeAll` شوف الكل, `recent.empty` لسه مفيش معاملات. No `count` variable, no `balance` keys.
- [x] T002 [P] Create `src/i18n/locales/en/home.json` with the same keys and the English values from contracts/home-ui.md §6, except `card.title` = **"Net in occasions"** (owner decision, plan Decision 1). Labels: "You're owed in occasions" / "You owe in occasions" / "Nothing owed in occasions".
- [x] T003 Register the `home` namespace in `src/i18n/index.ts`: import `./locales/ar/home.json` and `./locales/en/home.json`, add `'home'` to `ns`, and add `home` to both the `ar` and `en` resources (same pattern as `transactions`). Depends on T001, T002.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: the read path and the screen shell every story renders into: feature hook over the existing cached list, header with the account action, sync indicator, greeting, and the shared loading/error states.

**⚠️ CRITICAL**: no user story work starts until this phase is done.

- [x] T004 Create `src/features/home/useDashboard.ts` exporting `useDashboard()` built on the existing `useTransactions()` (same `['transactions','list']` cache as the Transactions tab; no new query key, no mutation hook, no `syncEngine` call). Return `{ loading, error, retry, transactions }` for now, passing `loading` / `error` (`TransactionsErrorKey | null`) / `retry` straight through. Later stories add `summary`, `recent`, `months`.
- [x] T005 Replace the placeholder in `src/app/(app)/(tabs)/index.tsx` with the Home shell (layout only, no calculations): `AppHeader variant="root"` with title `home:header.title`, subtitle `home:header.subtitle`, `leadingIcon` Lucide `BookOpen`, `trailing` one `HeaderIconAction` with Lucide `UserRound`, `accessibilityLabel` `home:header.account`, `router.push('/(app)/account')` (FR-014; no search, no bell, FR-017); `SyncStatusIndicator` at the top as on the other tabs (FR-013); a `ScrollView` body; greeting `home:greeting.named` with `useAuth().profile?.displayName` trimmed, or `home:greeting.plain` when empty/missing (FR-008); tagline `home:tagline`. Depends on T003, T004.
- [x] T006 In `src/app/(app)/(tabs)/index.tsx`, wire `useDashboard()` states using the Transactions tab's shared pattern (FR-015): `loading` → `ActivityIndicator` in place of the data blocks (no zero figures shown); `error` → `transactions:loadFailed` text + `Button` `transactions:retry` calling `retry` (no partial figures). Reuse the existing keys; no new copy. Depends on T005.

**Checkpoint**: Home shows header, account action, sync indicator, greeting, and loading/error states; Account is reachable from the header.

---

## Phase 3: User Story 1 - See where I stand at a glance (Priority: P1) 🎯 MVP

**Goal**: summary card with total received, total paid and the cash-flow net in the who-owes-whom direction (FR-002–FR-004), plus the two navigation-only buttons (FR-018).

**Independent Test**: seed received 14,500 / paid 8,200 → card shows 14,500, 8,200, net 6,300 red with `عليك في المناسبات`, no sign, no badge; received 2,000 / paid 5,000 → 3,000 green `ليك في المناسبات`; received = paid or no data → no number, only `ملكش فلوس في المناسبات` neutral (quickstart 1–4).

### Tests for User Story 1 ⚠️ write first, confirm they FAIL

- [x] T007 [P] [US1] Create `tests/unit/home/cashFlow.test.ts` with `summarizeCashFlow` cases: received 14,500 / paid 8,200 EGP (as minor units ×100) → `receivedMinor`, `paidMinor`, `netMinor` 6,300 and `direction 'userOwes'`; received 2,000 / paid 5,000 → `netMinor` −3,000 and `'owedToUser'`; equal totals → `netMinor 0n`, `'settled'`; empty input → all `0n`, `'settled'`; exact `bigint` sums whose total exceeds `Number.MAX_SAFE_INTEGER` (2^53) minor units; all results are `bigint`.

### Implementation for User Story 1

- [x] T008 [US1] Create `src/features/home/cashFlow.ts` with `type CashFlowDirection = 'userOwes' | 'owedToUser' | 'settled'` and pure `summarizeCashFlow(items: Iterable<{ direction: Direction; amountMinor: number }>)` → `{ receivedMinor, paidMinor, netMinor, direction }` (all `bigint`; `netMinor = receivedMinor − paidMinor`; `> 0n` → `'userOwes'`, `< 0n` → `'owedToUser'`, `0n` → `'settled'`). No React, no i18n, no import of `deriveBalance` / `BalanceStatus`. Makes T007 pass.
- [x] T009 [P] [US1] Create `src/design-system/CashFlowSummary.tsx` with props `{ title, receivedLabel, paidLabel, receivedMinor, paidMinor, netMinor, direction, directionLabel, currencyLabel }` (contracts §4): net headline with the wallet icon tile; amount `formatAmount(netMinor)` (absolute, no sign) in the `paid` color role for `'userOwes'` and `received` for `'owedToUser'`, with `currencyLabel` and `directionLabel`; `'settled'` → no amount, only `directionLabel` in `neutral`; below it two tiles, received (`ArrowDown`, received surface) and paid (`ArrowUp`, paid surface) with `formatAmount`. Surface, `lg` radius, `elevation1` from tokens. One accessibility label for the headline. No `Badge`, no person-balance text, no i18n inside the component. Depends on T008 (imports `CashFlowDirection`).
- [x] T010 [US1] Extend `src/features/home/useDashboard.ts`: add `summary` = `useMemo(() => summarizeCashFlow(transactions), [transactions])`. Depends on T008.
- [x] T011 [US1] In `src/app/(app)/(tabs)/index.tsx`, render `CashFlowSummary` under the greeting with `title` `home:card.title`, `receivedLabel` `transactions:direction.received`, `paidLabel` `transactions:direction.paid`, `currencyLabel` `common:currency.EGP`, `directionLabel` from `home:card.userOwes` / `home:card.owedToUser` / `home:card.settled` by `summary.direction`. Never `common:balance.*`. Depends on T009, T010.
- [x] T012 [US1] In `src/app/(app)/(tabs)/index.tsx`, add the two navigation-only buttons under the card: primary `Button` `home:actions.record` with `Plus` → `/transaction/new`, secondary `Button` `home:actions.addPerson` with `UserPlus` → `/person/new` (FR-018). No write, no sync call. Depends on T011.

**Checkpoint**: US1 works alone (quickstart scenarios 1–4, 9, 10).

---

## Phase 4: User Story 2 - See my latest activity (Priority: P2)

**Goal**: the 3 newest active transactions in Transactions-tab rows and order, a "see all" action, row tap to details (FR-005, FR-006).

**Independent Test**: record 4 transactions with different dates → the newest 3 show in Transactions-tab order; tap a row → its details screen; "see all" → Transactions tab; fewer than 3 → only those; none → shared empty state (quickstart 5).

No test tasks: `slice(0, 3)` over an already-sorted list has no domain rule to test (research R11).

### Implementation for User Story 2

- [x] T013 [US2] Extend `src/features/home/useDashboard.ts`: add `recent` = `transactions.slice(0, 3)` (list is already newest date, then newest created; no re-sort).
- [x] T014 [US2] In `src/app/(app)/(tabs)/index.tsx`, add the recent section below the buttons: header row with title `home:recent.title` and a ghost/neutral `Button` `home:recent.seeAll` → `/transactions`; then `recent` mapped to `GroupedRow` + `TransactionRow` exactly as the Transactions tab renders them, each tap → `/transaction/${id}`; no placeholder rows. Depends on T013.
- [x] T015 [US2] In `src/app/(app)/(tabs)/index.tsx`, when `recent` is empty show the shared `EmptyState` with `home:recent.empty` and no action button. Depends on T014.

**Checkpoint**: US1 and US2 work independently.

---

## Phase 5: User Story 3 - See the recent trend (Priority: P3)

**Goal**: received/paid bars for the current month and the 3 before it, localized month names, compact values (FR-007).

**Independent Test**: transactions across 5 consecutive months → the 4 most recent calendar months show, oldest at the start edge (right in Arabic), with correct per-month sums; an empty month shows zero bars; values read like `3.2k / 1.8k` (quickstart 6).

### Tests for User Story 3 ⚠️ write first, confirm they FAIL

- [x] T016 [P] [US3] Add `monthlyTotals` cases to `tests/unit/home/cashFlow.test.ts`: today `2026-12-15` → Sep, Oct, Nov, Dec of 2026, oldest first; per-month received and paid sums by `date` year-month; a month with no transactions → `0n` / `0n`; dates before the window and after the current month are not counted; year boundary (today `2027-01-10` → Oct 2026 … Jan 2027); all sums `bigint`. Same file as T007, so run after T007.
- [x] T017 [P] [US3] Add `formatCompactAmount` cases to `tests/unit/lib/money.test.ts`: `750` → `750`; `3,200` → `3.2k`; `14,000` → `14k` (trailing `.0` dropped); half-up rounding at one decimal (e.g. `3,250` → `3.3k`, `3,249` → `3.2k`); `999,900` → `999.9k`; `1,500,000` → `1.5M`; `0` → `0`; Latin digits and identical `k`/`M` output for `'ar'` and `'en'`. Values above are EGP; pass them as minor units (×100, e.g. 3,200 EGP = `320000n`), the same `amountMinor` convention as `formatAmount` (`MINOR_PER_MAJOR = 100n`).
- [x] T018 [P] [US3] Add `formatMonthName` cases to `tests/unit/lib/dates.test.ts`: `(2026, 1, 'ar')` → `يناير`, `(2026, 12, 'ar')` → `ديسمبر`, `(2026, 1, 'en')` → `January`, `(2026, 9, 'en')` → `September`; the same output regardless of device time zone (UTC formatter).

### Implementation for User Story 3

- [x] T019 [US3] Add pure `monthlyTotals(items: Iterable<{ direction; amountMinor; date }>, today: string, months = 4)` to `src/features/home/cashFlow.ts`: returns `{ year, month, receivedMinor, paidMinor }[]` oldest first, ending with `today`'s month; buckets by the `YYYY-MM` prefix of `date` as text (no `Date` conversion); empty months are zeros; dates outside the window, including future months, are ignored. Makes T016 pass.
- [x] T020 [P] [US3] Add `formatCompactAmount(amountMinor: bigint, language: 'ar' | 'en'): string` to `src/lib/money.ts` with integer `bigint` math (no float, no `Intl` compact notation): below 1,000 EGP → `formatAmount`; 1,000 to below 1,000,000 → thousands, one decimal half-up, trailing `.0` dropped, suffix `k`; 1,000,000 and above → millions, same rounding, suffix `M`. Latin digits and the locale's decimal separator as `formatAmount`; same suffixes in both languages (plan Decision 2). Makes T017 pass.
- [x] T021 [P] [US3] Add `formatMonthName(year: number, month: number, language: string): string` to `src/lib/dates.ts`: one cached `Intl.DateTimeFormat` per language, `{ month: 'long', timeZone: 'UTC' }`, `en-GB` for English as `formatCalendarDate` does. Makes T018 pass.
- [x] T022 [P] [US3] Create `src/design-system/MonthlyBars.tsx` with props `{ title, receivedLabel, paidLabel, months: { label, valueLabel, accessibilityLabel, receivedMinor, paidMinor }[] }` (contracts §4): card with a title (no subtitle) and legend dots in the received and paid colors with text labels, centred against the title; one `flexDirection: 'row'` of month columns (RTL mirrors by itself), each one stacked plain `View` column, received at the bottom and paid on top with no gap, height = received + paid scaled to the tallest month's total, a zero series takes no space, zero month → no column; the `valueLabel`s in one aligned row at the top of the plot, each centred over its column; a 1dp baseline directly under the columns, `label` below it; `accessibilityLabel` per column. No SVG, no i18n or money logic inside.
- [x] T023 [US3] Extend `src/features/home/useDashboard.ts`: add `months` = `useMemo(() => monthlyTotals(transactions, todayIso()), [transactions])`. Depends on T019.
- [x] T024 [US3] In `src/app/(app)/(tabs)/index.tsx`, render `MonthlyBars` between the buttons and the recent section (export order) with `title` `home:chart.title` (no subtitle), legend labels `transactions:direction.received` / `.paid`, and per month: `label` = `formatMonthName(year, month, language)`, `valueLabel` = `home:chart.pair` with `formatCompactAmount` of received and paid, `accessibilityLabel` with the month name and the exact `formatAmount` values. Depends on T020, T021, T022, T023.

**Checkpoint**: all three stories work independently.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [x] T025 Run `npm test -- tests/unit/home tests/unit/lib/money.test.ts tests/unit/lib/dates.test.ts`, `npx tsc --noEmit` and `npx eslint .`; all green. Run `prettier --check` on the changed files only (cerebrum: not repo-wide).
- [x] T026 Review the changed files against the scope fence above: no new dependency, no file outside the list, no change to the repository, query keys, store, sync or `(tabs)/_layout.tsx`; no hardcoded user-facing text; no `common:balance.*` key, `BalanceSummary`, `Badge` or `deriveBalance` import on Home (FR-004, SC-007).
- [X] T027 Run the manual scenarios 1–13 of `specs/008-home-dashboard/quickstart.md` on the phone (dev build): Arabic RTL and English LTR, light and dark, offline, outbox unchanged after using Home (SC-004), large account within 1 s (SC-002). English LTR half of scenario 13 deferred to the Settings feature, which brings the language switcher (app language is fixed to Arabic until then); scenario 13 accepted as Arabic-only for now. SC-002 judged on its own wording ("within 1 second of opening the tab"): release build, 5 cold starts, Home mounted → figures median 142 ms (128–154 ms), pass. Cold start → figures median 1.15 s (1.05–1.22 s), of which about 1 s is app start-up and local store opening before Home mounts; cold-start time is outside the dashboard and is a separate follow-up.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup; blocks all stories.
- **US1 (Phase 3)**, **US2 (Phase 4)**, **US3 (Phase 5)**: after Foundational. Logically independent; all three edit `useDashboard.ts` and `index.tsx`, so those tasks run one at a time across stories. Default order P1 → P2 → P3.
- **Polish (Phase 6)**: after the stories you ship.

### Dependency Graph

```text
T001 ─┐
T002 ─┴─ T003 ─┐
       T004 ───┴─ T005 ─ T006 ─┬─ US1: T007 → T008 ─┬─ T009 ─┐
                               │                    └─ T010 ─┴─ T011 ─ T012
                               ├─ US2: T013 ─ T014 ─ T015
                               └─ US3: T016 → T019 ─ T023 ─┐
                                       T017 → T020 ────────┤
                                       T018 → T021 ────────┼─ T024
                                       T022 ───────────────┘
All stories ─ T025 ─ T026 ─ T027
```

Shared-file serialization: `useDashboard.ts` (T004, T010, T013, T023), `index.tsx` (T005, T006, T011, T012, T014, T015, T024), `cashFlow.ts` (T008, T019), `cashFlow.test.ts` (T007, T016).

### Within Each Story

- Tests first and failing, then the pure function, then the component, then the hook, then the screen wiring.

### Parallel Opportunities

- Setup: T001 ∥ T002.
- Foundational: T004 can be written while T001–T003 run (different files).
- US1: T007 ∥ (nothing else until T008); after T008, T009 ∥ T010.
- US3: T016 ∥ T017 ∥ T018 (three test files); then T019 ∥ T020 ∥ T021 ∥ T022 (four different files).
- US3's T017/T018/T020/T021/T022 touch no file US1 or US2 touch, so they can run alongside US1/US2.

---

## Parallel Example: User Story 1

```text
Task: "T007 summarizeCashFlow tests in tests/unit/home/cashFlow.test.ts"
# after T008:
Task: "T009 CashFlowSummary in src/design-system/CashFlowSummary.tsx"
Task: "T010 summary in src/features/home/useDashboard.ts"
```

## Parallel Example: User Story 3

```text
Task: "T016 monthlyTotals tests in tests/unit/home/cashFlow.test.ts"
Task: "T017 formatCompactAmount tests in tests/unit/lib/money.test.ts"
Task: "T018 formatMonthName tests in tests/unit/lib/dates.test.ts"
# then:
Task: "T019 monthlyTotals in src/features/home/cashFlow.ts"
Task: "T020 formatCompactAmount in src/lib/money.ts"
Task: "T021 formatMonthName in src/lib/dates.ts"
Task: "T022 MonthlyBars in src/design-system/MonthlyBars.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup → Phase 2 Foundational.
2. Phase 3 US1 → stop and check quickstart 1–4, 9, 10.
3. Home already answers "where do I stand"; it can ship here.

### Incremental Delivery

1. Setup + Foundational → shell with header, account action, states.
2. - US1 → summary card and buttons (MVP).
3. - US2 → recent transactions.
4. - US3 → 4-month chart.
5. Polish → automated checks, scope review, quickstart on the phone.

---

## Notes

- No Git write is part of any task (Constitution X); commits only on the owner's explicit request.
- Home writes nothing and triggers no sync (FR-009); every action is navigation.
- Money is `bigint` end to end in the helpers; display only through `formatAmount` / `formatCompactAmount`.
