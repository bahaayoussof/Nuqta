# Feature Specification: Home Dashboard

**Feature Branch**: `feature/008-home-dashboard`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "A read-only Dashboard overview that answers 'where do I stand' on one screen, replacing the placeholder. Nothing on it writes, edits or triggers a sync. Every number comes from data that already exists: no new tables, and no new queries invented for this screen, reuse what the app already has."

**Visual reference**: `files/design/exports/home_screen/` (light, Arabic) — the only Home/dashboard design in the repo. Composition rules: `files/design/DESIGN.md` §25 "Home Composition" (approved baseline screen). The summary card shows the cash-flow net with its own labels (FR-004, owner decision 2026-12-08, second entry in Clarifications). The export's green "+6,300" labelled `ليك في المناسبات` for received > paid is the design's own inconsistency (received more means the user owes) and is not copied. DESIGN.md §16 balance wording and colors (approved 2026-12-03, spec 005 Q1/R3) stay unchanged for person balances and everywhere else; the card's labels are the one place Home uses wording other than §16's.

## Clarifications

### Session 2026-12-08

- Q: Where does the Account entry go, since the placeholder Home holds the only path to the Account screen and the Settings tab is not built? (FR-014) → A: A small account action in the Home header that opens the existing Account screen (sign-out, delete account). One icon, no menu. It is the only addition to the design.
- Q: Should Home keep the design's two buttons `سجّل معاملة` and `ضيف شخص` when Home itself must write nothing? (FR-018) → A: Keep both exactly as the design shows them, as navigation-only shortcuts into the existing Add Transaction and Add Person screens. Home itself still writes nothing.
- Q: Should the summary card follow the design's green "+6,300 ليك في المناسبات" or the app's person-balance wording from DESIGN.md §16? (FR-004, User Story 1) → A: Follow the design (owner decision). The card is a cash-flow figure, total received − total paid, and is NOT a person balance. Positive: the design's green with its label `ليك في المناسبات`; zero: neutral; negative: mirrored in the paid color family with matching wording. §16 wording and colors (`عليك` / `ليك فلوس` / `خالص`) stay exactly as they are for person balances and everywhere else. The two metrics are defined separately (Key Entities) and Home never mixes them. This is the one place the design overrides §16's wording. _(Colors and direction of this answer superseded by the next entry, same day; the cash-flow / person-balance separation stands.)_
- Q: Which way do the card's colors and labels point — the export's green `ليك في المناسبات` for received > paid, or the direction of who owes whom? (FR-004, User Story 1; owner correction 2026-12-08, replaces the "follow the design's colours" reading above) → A: Direction of who owes whom. People owe the user overall (paid > received): received family, green, `ليك في المناسبات`. The user owes overall (received > paid): paid family, red, `عليك في المناسبات`. Settled (received = paid): no number at all, only the copy `ملكش فلوس في المناسبات`. The export's green "+6,300" labelled `ليك في المناسبات` contradicts this and is recorded as the design's own inconsistency; it is not copied. The cash-flow net stays a separate metric from the person balance.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - See where I stand at a glance (Priority: P1)

The user opens the app (Home tab) and immediately sees, for all their recorded transactions: the total they received, the total they paid, and the cash-flow net (received − paid) with the design's own wording and colors. The card is a cash-flow figure, not a balance with any person, so it never uses the person-balance wording.

**Why this priority**: This is the question the screen exists to answer. On its own it already replaces the placeholder with something useful.

**Independent Test**: Seed an account with known received and paid transactions, open Home, and compare the three figures and the cash-flow label and color with hand-calculated values.

**Acceptance Scenarios**:

1. **Given** active transactions received 14,500 and paid 8,200, **When** the user opens Home, **Then** it shows received 14,500, paid 8,200, cash-flow net 6,300 in the paid (red) color family with the label `عليك في المناسبات` (the user owes overall), in the same currency label used elsewhere, with no sign.
2. **Given** received 2,000 and paid 5,000, **When** Home opens, **Then** the cash-flow net shows 3,000 in the received (green) color family with the label `ليك في المناسبات` (people owe the user overall), with no sign.
3. **Given** received equals paid (including no transactions), **When** Home opens, **Then** the card shows no net number at all, only the copy `ملكش فلوس في المناسبات` in the neutral color.
4. **Given** any of the above, **When** Home opens, **Then** no person-balance label (`عليك` / `ليك فلوس` / `خالص` / `عنده`) or balance-status badge appears on the card.
5. **Given** a transaction was deleted (archived), **When** Home opens, **Then** it is excluded from every figure.
6. **Given** the user records, edits or deletes a transaction elsewhere, **When** they return to Home, **Then** all figures reflect the change without a manual refresh.
7. **Given** the device is offline, **When** Home opens, **Then** figures show from the on-device data exactly as online.

---

### User Story 2 - See my latest activity (Priority: P2)

Below the summary, the user sees their most recent transactions (newest first) in the same row format as the Transactions tab, and can jump to the full list or to a transaction's details.

**Why this priority**: Confirms recent entries landed and gives a fast way into details, but the summary alone already answers "where do I stand".

**Independent Test**: Record four transactions with different dates; open Home; verify the newest three show in order, and that "see all" and tapping a row navigate correctly.

**Acceptance Scenarios**:

1. **Given** more than three active transactions, **When** Home opens, **Then** exactly the three newest show, ordered the same way as the Transactions tab (newest transaction date first, then newest created).
2. **Given** a row, **When** the user taps it, **Then** that transaction's existing details screen opens.
3. **Given** the recent section, **When** the user taps "see all" (`شوف الكل`), **Then** the Transactions tab opens.
4. **Given** fewer than three transactions, **When** Home opens, **Then** only those show, with no placeholder rows.

---

### User Story 3 - See the recent trend (Priority: P3)

The user sees a simple chart comparing how much they received and paid in each of the last four months.

**Why this priority**: Context on top of the totals; least essential to "where do I stand".

**Independent Test**: Seed transactions across five consecutive months; open Home; verify the four most recent calendar months show with correct per-month received and paid sums, and the oldest month is not shown.

**Acceptance Scenarios**:

1. **Given** today is in December, **When** Home opens, **Then** the chart shows September, October, November and December, in chronological order reading in the layout direction (RTL in Arabic, LTR in English).
2. **Given** a month with no transactions, **When** Home opens, **Then** that month still appears with zero-height bars and zero values.
3. **Given** transactions in a month, **Then** that month's received bar equals the sum of its received transactions and its paid bar the sum of its paid transactions, by transaction date.
4. **Given** the chart, **Then** each pair is distinguishable without relying on color alone (legend labels and per-month values are shown).

---

### Edge Cases

- **New account, no transactions**: summary shows received 0, paid 0, no net number, only `ملكش فلوس في المناسبات`; the recent section shows the shared empty state; the chart shows four months of zeros (or is replaced by the empty state — see Assumptions).
- **Very large totals**: figures stay exact (no rounding or overflow) and fit the layout without being cut off.
- **Transactions dated in the future** (beyond the current month): counted in totals and recent rows; not shown in the chart (outside the four-month window).
- **Deleted person or occasion** referenced by a recent transaction: the row still shows the archived name, as on the Transactions tab.
- **Local data read fails**: Home shows the shared load-error state with a retry; no partial or zero figures are shown as if real.
- **Data still loading**: the shared loading state shows; no zero figures flash before real data.
- **Sync review needed**: the existing sync status indicator shows at the top, as on the other tabs; it only opens the existing review screen.
- **Language / direction switch**: all text, numbers, month names and currency follow the app language; layout mirrors.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The Home tab MUST replace the current placeholder screen with the dashboard described here, keeping the canonical bottom navigation with Home selected.
- **FR-002**: Home MUST show the total received and the total paid over all active (non-deleted) transactions of the signed-in account, all time.
- **FR-003**: Home MUST show the cash-flow net as total received − total paid, computed exactly from the same transactions (never stored).
- **FR-004**: The cash-flow net MUST show who owes whom overall (owner decision 2026-12-08, corrected the same day): people owe the user overall (paid > received) = received (green) color family with the label `ليك في المناسبات`; the user owes overall (received > paid) = paid (red) color family with the label `عليك في المناسبات`; in both cases the amount is the absolute difference, shown without a sign (color and label carry the direction). Settled (received = paid) = no number at all, only the copy `ملكش فلوس في المناسبات` in the neutral color. The export's green "+6,300" labelled `ليك في المناسبات` for received > paid is the design's own inconsistency and MUST NOT be copied. The card MUST NOT show any person-balance label or status badge (`عليك` / `ليك فلوس` / `عنده` / `خالص`), and its title and labels MUST be separate text from the person-balance texts, so the card cannot be read as a balance. DESIGN.md §16 wording and colors stay unchanged for person balances and everywhere else; the card's labels are the one place Home uses wording other than §16's.
- **FR-005**: Home MUST show the three most recent active transactions in the same row format and order as the Transactions tab; tapping a row MUST open that transaction's existing details screen.
- **FR-006**: Home MUST offer a "see all" action that opens the Transactions tab.
- **FR-007**: Home MUST show a received/paid comparison for the four most recent calendar months (current month and the three before it), by transaction date in the device's local calendar, with month names and values localized.
- **FR-008**: Home MUST show a greeting with the user's stored display name; if no name is available, the greeting MUST show without a name. No sample names.
- **FR-009**: Home MUST NOT create, edit, delete or archive any data, and MUST NOT start, retry or force a sync. Every action on it only navigates to existing screens.
- **FR-010**: Every figure MUST come from transaction data the app already holds on the device and already reads for the Transactions tab; this feature MUST NOT add new stored data or new data sources.
- **FR-011**: Home MUST work fully offline, identically to online.
- **FR-012**: All figures MUST refresh automatically after any transaction, person or occasion change made elsewhere in the app.
- **FR-013**: Home MUST show the existing sync status indicator at the top, as the other tabs do.
  > **Note (2026-12-09, spec 010-settings-screen, applies when 010 ships):** superseded — the sync
  > status indicator is removed from Home (and Persons, Transactions, Occasions) and lives only in
  > Settings (010 FR-004). The "Sync review needed" edge case above is superseded the same way.
- **FR-014**: The Home header MUST show one small account action (a single icon, no menu) that opens the existing Account screen (sign-out, delete account). It replaces the placeholder's Account button, the only path to Account while the Settings tab is not built, and is the only addition to the design. It MUST have an accessible label.
- **FR-015**: Home MUST show the shared loading, load-error-with-retry and empty states (DESIGN.md §43) rather than new visuals.
- **FR-016**: All user-facing text MUST be localized (Arabic first, English ready), with locale-aware numbers, currency and month names, and correct RTL/LTR layout.
- **FR-017**: The design's header search and notifications (bell) buttons MUST NOT be shown: no global search exists, and notifications are out of MVP scope (Constitution IX).
- **FR-018**: Home MUST show the design's primary button `سجّل معاملة` and secondary button `ضيف شخص` exactly as the design shows them (DESIGN.md §25). They are navigation-only: `سجّل معاملة` opens the existing Add Transaction screen and `ضيف شخص` the existing Add Person screen. Any save happens on those screens under their own rules; Home itself writes nothing (FR-009).

### Key Entities

- **Transaction** (existing): direction (received / paid), positive amount, transaction date, person, optional occasion, deleted flag. The only source of every figure on Home.
- **Cash-flow net** (derived, not stored; shown on Home only): total received − total paid over all of the account's active transactions, all persons together. It says who owes whom overall across all occasions. Positive (received more) = the user owes overall (red, `عليك في المناسبات`); negative (paid more) = people owe the user overall (green, `ليك في المناسبات`); zero = settled (no number, `ملكش فلوس في المناسبات`).
- **Person balance** (existing, derived, not stored; spec 005, DESIGN.md §16; NOT shown on Home): received − paid over one person's transactions. Positive = the user owes that person (`عليك`, red); negative = the person owes the user (`عنده` / `ليك فلوس`, green); zero = `خالص`. Same arithmetic and same color direction, but a different scope (one person vs. all persons) and different labels.
- **Rule**: the two metrics are never mixed. Home shows only the cash-flow net; person screens and lists show only person balances, with their wording unchanged.
- **Dashboard summary** (derived, not stored): total received, total paid and the cash-flow net.
- **Monthly comparison** (derived, not stored): for each of the four months, received sum and paid sum.
- **Profile** (existing): display name used in the greeting.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: On seeded test data, 100% of Home figures (received, paid, cash-flow net amount, color and label, or the settled copy; four monthly pairs) match hand-calculated values, including totals above 10 million in minor units with no rounding.
- **SC-002**: With the existing large test account (about 2,000 transactions), Home shows real figures within 1 second of opening the tab on the reference phone.
- **SC-003**: After recording, editing or deleting a transaction and returning to Home, the figures are updated on first view in 100% of trials.
- **SC-004**: Opening and using Home produces zero data changes and zero sync requests (verified by an unchanged local store and an empty outgoing queue).
- **SC-005**: Home reads correctly in Arabic RTL and English LTR, in light and dark themes, with no hardcoded text.
- **SC-006**: A user can tell whether they owe or are owed overall across all occasions within 5 seconds of opening the app.
- **SC-007**: Person balance labels and colors on Persons, Person Details and every other existing screen are unchanged after this feature (0 differences against the current app).

## Assumptions

- "Where do I stand" covers all time; no period filter on the totals (design shows none).
- One currency (the app's existing currency label); no conversion.
- "Recent" = 3 rows, matching the design.
- The four chart months are consecutive calendar months ending with the current month. The export's months (يناير، مارس، ابريل، مايو) skip February and are sample data, not a rule.
- Chart per-month values are shown in a compact form (as the export's "3.2k / 1.8k"); the exact compact format is a planning detail and must stay locale-aware.
- With no transactions at all, the chart shows four zero months rather than being hidden (simplest, no new state); the summary and recent sections use the shared empty state.
- The greeting subtitle uses the export's copy ("دفتر حي لمتابعة نقطة ومعاملات المناسبات") or approved final copy.
- Figures are derived from the same active-transactions read the Transactions tab already uses; totals and monthly sums are calculations over it, not new reads. The existing exact received − paid arithmetic is reused; only its presentation on Home differs (FR-004).
- Card copy: the three Arabic labels are the owner's (2026-12-08). The English labels and an English card title that does not say "balance" (the existing person-balance title is "Net balance") are drafted in the plan and confirmed by the owner. The Arabic card title stays the design's `صافي الحساب`, as its own text separate from the person-balance title.
- The simple four-month chart is approved by DESIGN.md §25 and is not "advanced analytics" under Constitution IX.
- Existing shared components (transaction row, grouped row surface, buttons, empty state, sync indicator, bottom navigation) are reused. The person-balance summary component is NOT reused for the Home card: it carries the person-balance title, colors and badge, which FR-004 forbids there. Any visual the export shows that has no shared component (cash-flow summary card with received/paid tiles, chart) is created once as a shared component per Constitution V.
- Persons and occasions totals (counts, per-occasion sums) are not on Home; the design shows none.
