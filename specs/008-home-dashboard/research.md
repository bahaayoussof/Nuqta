# Research: Home Dashboard (008)

All Technical Context unknowns resolved. Every item is Decision / Rationale / Alternatives. Items marked **OWNER CONFIRMS** are drafted wording or format choices the owner must confirm before implementation (spec Assumptions); they are not silent choices.

## R1. Data source

- **Decision**: Home reads the existing `transactionsListQueryOptions` (key `['transactions','list']`, `listActiveTransactions()` on the per-account local store). That is the same read and the same cache entry the Transactions tab uses. Totals, the cash-flow net, the monthly sums and the recent rows are pure calculations over that list.
- **Rationale**: FR-010 / user rule: no new tables, no new queries. The list is already active-only (archived excluded), sorted newest first (date, then created; 005 FR-015), carries `personName` / `occasionTitle` for the rows, and is invalidated by every transaction write (`afterTransactionWrite`) and by person/occasion renames (`invalidateTransactionNames`). FR-012 therefore holds with no new invalidation.
- **Alternatives**: a SQL `SUM … GROUP BY` read in the repository (rejected: a new query invented for this screen); reusing `personBalances()` and summing per person (rejected: it is a per-person balance read, and FR-004 forbids mixing the two metrics).

## R2. Cash-flow net arithmetic and direction

- **Decision**: new pure function `summarizeCashFlow(items)` → `{ receivedMinor, paidMinor, netMinor, direction }`, all amounts `bigint`. `netMinor = receivedMinor − paidMinor`. `direction`: `netMinor > 0n` → `'userOwes'` (paid family, red, `عليك في المناسبات`); `netMinor < 0n` → `'owedToUser'` (received family, green, `ليك في المناسبات`); `0n` → `'settled'` (no number, `ملكش فلوس في المناسبات`). Display amount = `formatAmount(netMinor)` (already absolute, no sign).
- **Rationale**: Constitution III: exact, deterministic, independently testable, derived and never stored. `bigint` follows 005 R9 (`deriveBalance`); totals of 2,000+ transactions up to 10 M EGP each stay exact. A named direction type, not the person-balance `BalanceStatus`, keeps the two metrics apart in code as the spec requires (no `BalanceStatus`, no `statusTone`, no `balance.*` keys on Home).
- **Alternatives**: call `deriveBalance()` and map its `status` (rejected: same numbers but it hands Home the person-balance type and invites reuse of its labels and colors); `number` sums (rejected: Constitution III, 005 R9).

## R3. Four-month window

- **Decision**: new pure function `monthlyTotals(items, today, months = 4)` → 4 entries `{ year, month, receivedMinor, paidMinor }` (bigint), oldest first, ending with the month of `today` (`todayIso()`, device-local calendar). A transaction counts in the month of its `date` string (`YYYY-MM-DD`, compared as year-month text, no `Date` conversion). Months with no transactions → zeros. Dates after the current month are ignored by the chart (spec Edge Cases). Year boundaries are handled (Jan → Oct–Jan).
- **Rationale**: spec FR-007 / US3. String year-month matching avoids time-zone shifts, the same rule as `src/lib/dates.ts`.
- **Alternatives**: rolling 120 days (rejected: the design labels calendar months).

## R4. Month names

- **Decision**: add `formatMonthName(year, month, language)` to `src/lib/dates.ts`: one cached `Intl.DateTimeFormat` per language with `{ month: 'long', timeZone: 'UTC' }` (`en-GB` for English, like `formatCalendarDate`). Arabic gives `يناير … ديسمبر`, matching the export.
- **Rationale**: Constitution VI (locale-aware month names); reuses the existing caching pattern (Hermes D5: one formatter per language).
- **Alternatives**: a hand-written month list in i18n JSON (rejected: Intl already does it, and it would be a second source).

## R5. Compact chart number format — **OWNER CONFIRMS**

- **Decision (draft)**: new pure `formatCompactAmount(amountMinor: bigint, language)` in `src/lib/money.ts`:
  - below 1,000 EGP: the whole amount via `formatAmount` (e.g. `750`);
  - 1,000 to below 1,000,000 EGP: thousands rounded half-up to one decimal, trailing `.0` dropped, suffix `k` (e.g. `3.2k`, `14k`, `999.9k`);
  - 1,000,000 EGP and above: millions to one decimal, suffix `M` (e.g. `1.5M`).
  - Latin digits and the locale's decimal separator (as `formatAmount`), and the same `k` / `M` suffix in both languages, as the export shows `3.2k / 1.8k` in the Arabic UI.
  - Each month's pair is shown as `received / paid`, as in the export. The exact amounts are in the chart's accessibility label.
- **Rationale**: matches the export; integer `bigint` arithmetic (no float for money, Constitution III); `Intl.NumberFormat({ notation: 'compact' })` is avoided because its Hermes support is unverified and its Arabic output (`3.2 ألف`) would not match the design.
- **Alternatives for the owner**: (a) Arabic suffix `ألف` / `مليون` in Arabic and `k` / `M` in English; (b) no compact form: the full amount (`3,200`), which may not fit four columns on small phones.

## R6. Chart rendering

- **Decision**: plain `View` bars (height = value ÷ largest of the 8 values × bar area; zero → no bar), no SVG. Columns are a `flexDirection: 'row'` row, so RTL mirrors automatically: the oldest month sits at the start edge (right in Arabic), and the order reads chronologically in both directions (spec US3 #1).
- **Rationale**: the export is four pairs of rounded rectangles; Views draw that with no new code paths. `react-native-svg` stays available but is not needed (Constitution II).
- **Alternatives**: `react-native-svg` rects (rejected: more code for the same picture; reconsider only if a later chart needs paths or axes).

## R7. English card title and labels — **OWNER CONFIRMS**

The Arabic copy is fixed (design + owner, 2026-12-08). English must not say "balance" (the person-balance title is "Net balance").

| Key                 | Arabic (fixed)           | English (draft)             |
| ------------------- | ------------------------ | --------------------------- |
| card title          | `صافي الحساب`            | **"Occasions overall"**     |
| people owe the user | `ليك في المناسبات`       | "You're owed in occasions"  |
| the user owes       | `عليك في المناسبات`      | "You owe in occasions"      |
| settled             | `ملكش فلوس في المناسبات` | "Nothing owed in occasions" |

Other copy (greeting, tagline, chart title/subtitle, "see all", account action label, load error, empty) comes from the export's Arabic; the English is drafted in `contracts/home-ui.md` §i18n, for the owner to review with the rest.

- **Alternatives for the card title**: "Occasions net", "Overall position".

## R8. Header

- **Decision**: `AppHeader variant="root"`, title `نُقْطَة`, subtitle `الرئيسية`, `leadingIcon` Lucide `BookOpen` (closest Lucide match to the export's `book_2`), `trailing` = one `HeaderIconAction` with Lucide `UserRound`, accessible label `الحساب` / "Account", opening `/(app)/account` (FR-014). No search, no bell (FR-017).
- **Rationale**: reuses the existing header and its existing icon action; the route is the one the placeholder already uses.
- **Alternatives**: `CircleUserRound` / `Settings` icon (rejected: Settings is the coming-soon tab; it would read as that tab).

## R9. Screen container

- **Decision**: a `ScrollView`, not a `FlatList`: at most 3 rows (FR-005); rows use `GroupedRow` + `TransactionRow` exactly as the Transactions tab does.
- **Rationale**: virtualization is for long lists (followup-005); 3 rows need none.

## R10. Greeting name

- **Decision**: `useAuth().profile?.displayName` (already loaded by `(app)/_layout.tsx`). Trimmed empty / missing → the greeting without a name.
- **Alternatives**: none; no new profile read.

## R11. Tests (Constitution VII)

- **Decision**: unit tests only, for the money and direction logic: `summarizeCashFlow` (direction both ways + settled; exact `bigint` above 2^53 minor units; the 14,500 / 8,200 → userOwes 6,300 case), `monthlyTotals` (4-month window, empty months, year boundary, future dates excluded, per-direction sums), `formatCompactAmount` (thresholds, rounding, trailing `.0`, both languages), `formatMonthName` (ar/en). No snapshot or style tests of the screen or components.
- **Rationale**: the constitution requires tests for financial calculations and direction semantics; it forbids visual over-testing. Navigation-only buttons have no mutation flow to test.
