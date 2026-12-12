# UI Contract: Home Dashboard (008)

Internal contracts between layers (Constitution VIII: screen → feature hook → repository). No external API, no server change.

## 1. Pure domain functions (`src/features/home/cashFlow.ts`)

```ts
type CashFlowDirection = 'userOwes' | 'owedToUser' | 'settled';

summarizeCashFlow(items: Iterable<{ direction: Direction; amountMinor: number }>):
  { receivedMinor: bigint; paidMinor: bigint; netMinor: bigint; direction: CashFlowDirection }

monthlyTotals(items: Iterable<{ direction: Direction; amountMinor: number; date: string }>,
              today: string /* YYYY-MM-DD */, months?: number /* default 4 */):
  { year: number; month: number; receivedMinor: bigint; paidMinor: bigint }[]  // oldest first
```

No React, no store, no i18n. Deterministic.

## 2. Formatting helpers (shared libs)

- `src/lib/money.ts`: `formatCompactAmount(amountMinor: bigint, language: 'ar' | 'en'): string`. Thresholds in research R5 (**owner confirms**).
- `src/lib/dates.ts`: `formatMonthName(year: number, month: number, language: string): string`. Cached `Intl.DateTimeFormat`, `month: 'long'`, UTC.

## 3. Feature hook (`src/features/home/useDashboard.ts`)

```ts
useDashboard(): {
  loading: boolean;
  error: TransactionsErrorKey | null;   // from useTransactions()
  retry: () => void;
  summary: CashFlowSummary;             // useMemo over transactions
  months: MonthTotals[];                // useMemo over transactions + todayIso()
  recent: TransactionListItem[];        // transactions.slice(0, 3)
}
```

Built on `useTransactions()` (same query key / cache as the Transactions tab). No mutation hook, no `syncEngine` call, no new query key.

## 4. Shared components (`src/design-system/`)

### `CashFlowSummary` (new — the one summary card, spec Assumptions)

Props: `{ title: string; receivedLabel: string; paidLabel: string; receivedMinor: bigint; paidMinor: bigint; netMinor: bigint; direction: CashFlowDirection; directionLabel: string; currencyLabel: string }`.
Layout per export: net headline (amount in `received`/`paid` color + currency + label line) with the wallet icon tile; below it two tiles, received (`ArrowDown`, received surface) and paid (`ArrowUp`, paid surface). `settled` → no amount, only `directionLabel` in `neutral`. Radius/elevation from tokens (surface, `lg` radius, `elevation1`). One accessibility label for the headline. No `Badge`, no person-balance text.

### `MonthlyBars` (new — chart)

Props: `{ title: string; receivedLabel: string; paidLabel: string; months: { label: string; valueLabel: string; accessibilityLabel: string; receivedMinor: bigint; paidMinor: bigint }[] }`.
Card with a title (no subtitle) and, on the same line and vertically centred against it, legend dots (`received`, `paid`; text labels so color is never the only signal). One stacked `View` column per month: received at the bottom, paid on top, no gap, one rounded top; the column height is received + paid, scaled to the tallest month's total, and a month with one series at zero shows a single color. The `valueLabel`s sit in one aligned row at the top of the plot, each centred over its column, independent of the column heights. A 1dp baseline (the `divider` token, inset like the plot) runs directly under the columns, which stand on it, with the month `label`s below it. Row direction follows the layout (RTL mirrors). Labels are passed in already formatted; the component has no i18n or money logic.

*Superseded by owner 2026-12-12: no `valueLabel` is drawn or passed; the exact amounts stay in each column's `accessibilityLabel`. `chart.pair` is removed.*

### Reused unchanged

`AppHeader` (root) + `HeaderIconAction`, `Button` (primary + secondary, with `Plus` / `UserPlus` icons), `GroupedRow`, `TransactionRow`, `EmptyState`, `SyncStatusIndicator`, `BottomNavigation` (via tabs layout), `ActivityIndicator` + `Button` retry pattern of the Transactions tab.

## 5. Screen (`src/app/(app)/(tabs)/index.tsx`, replaces the placeholder)

Order (export): header → sync indicator → greeting → `CashFlowSummary` → two buttons → `MonthlyBars` → recent section header (title + "see all" ghost/neutral button) → 0–3 `GroupedRow`+`TransactionRow`.

> **Note (2026-12-09, spec 010-settings-screen, applies when 010 ships):** the sync indicator is removed from Home; the order becomes header → greeting → … (010 FR-004).

Navigation only:

| Action              | Route                              |
| ------------------- | ---------------------------------- |
| header account icon | `/(app)/account`                   |
| `سجّل معاملة`       | `/transaction/new`                 |
| `ضيف شخص`           | `/person/new`                      |
| "see all"           | Transactions tab (`/transactions`) |
| recent row          | `/transaction/${id}`               |

States: `loading` → spinner in place of the card/chart/recent block; `error` → `transactions:loadFailed`-style message + retry (shared pattern); no transactions → card shows settled, chart zeros, recent section shows `EmptyState` (title + body, no action — the record button is already on screen).

## 6. i18n (new namespace `home`, registered in `src/i18n/index.ts`)

| Key                    | ar                                                     | en (draft, **owner confirms**)        |
| ---------------------- | ------------------------------------------------------ | ------------------------------------- |
| `header.title`         | نُقْطَة                                                | Nuqta                                 |
| `header.subtitle`      | الرئيسية                                               | Home                                  |
| `header.account`       | الحساب                                                 | Account                               |
| `greeting.named`       | أهلاً بيك، {{name}}                                    | Welcome, {{name}}                     |
| `greeting.plain`       | أهلاً بيك                                              | Welcome                               |
| `tagline`              | دفتر حي لمتابعة نقطة ومعاملات المناسبات                | A live ledger for your occasion gifts |
| `card.title`           | صافي الحساب                                            | Net in occasions                      |
| `card.owedToUser`      | ليك في المناسبات                                       | You're owed in occasions              |
| `card.userOwes`        | عليك في المناسبات                                      | You owe in occasions                  |
| `card.settled`         | ملكش فلوس في المناسبات                                 | Nothing owed in occasions             |
| `actions.record`       | سجّل معاملة                                            | Add transaction                       |
| `actions.addPerson`    | ضيف شخص                                                | Add person                            |
| `chart.title`          | معاملات آخر 4 شهور                                     | Last 4 months                         |
| `chart.subtitle`       | مقارنة شهرية بين الاستلام والدفع                       | Monthly received vs. paid             |
| `chart.pair`           | {{received}} / {{paid}}                                | {{received}} / {{paid}}               |
| `recent.title`         | آخر المعاملات                                          | Recent transactions                   |
| `recent.seeAll`        | شوف الكل                                               | See all                               |
| `recent.empty`         | لسه مفيش معاملات                                       | No transactions yet                   |
| `loadFailed` / `retry` | (reuse wording of `transactions:loadFailed` / `retry`) | —                                     |

*Superseded by 010 (owner 2026-12-10): the two buttons under the card and the `actions.*` strings are removed; adding goes through the Home FAB and its sheet (`010-settings-screen/contracts/settings-ui.md` §5b). The chart sits directly under the card. The sheet's rows carry the FAB icons: سجّل معاملة bill-plus, ضيف شخص `user-plus`, ضيف مناسبة `gift` (same as the Occasions FAB).*

Received / paid labels reuse `transactions:direction.received` / `direction.paid`; currency reuses the existing currency label key. Never the `common:balance.*` keys. No `count` interpolation variable (cerebrum).

Greeting copy note: DESIGN.md §25 says `أهلاً بيك`, the export says `أهلاً بك`; the plan uses §25's `أهلاً بيك` (Egyptian, consistent with the app's copy). **Owner confirms.**
