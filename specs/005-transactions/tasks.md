---

description: "Task list for 005 Transactions"
---

# Tasks: Transactions

**Input**: Design documents from `specs/005-transactions/` — [plan.md](plan.md), [spec.md](spec.md),
[research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)
([sync-protocol](contracts/sync-protocol.md), [ui-screens](contracts/ui-screens.md)),
[quickstart.md](quickstart.md)

**Status**: Draft (re-approval needed) — re-scoped by the 2026-12-03 split into 007 / 005 / 006;
the earlier approval no longer covers this version. Implementation not authorized — no task may
start until the user explicitly authorizes implementation.

**Scope after the 2026-12-03 split** (user-approved migration map): 005 **stores and queues**
transactions in the existing per-account store and outbox **without syncing them** — a hold rule
(FR-018h) keeps every queued transaction change unsent until 006 replaces it with the dependency
rule. 005 is an **internal milestone**: it is never released alone and **must release together
with [006 Transactions Sync](../006-transactions-sync/spec.md)**. [007 Local Store Safety](../007-store-safety/spec.md)
is delivered first; 005 relies on its schema detection and removal path. Moved parts are marked
*(moved to 006/007)* where they used to be; IDs are kept.

**Moved tasks**: T001 (governance) → 007 T001-007 and 006 T001-006; T003, T007–T016 → 007;
T005, T006, T020, T021, T026, T029–T031, T033, T034, T052–T054, T056, T064–T067 → 006; T070, T072 → 007;
split: T027 → T027a/T027b, T028 → T028a/T028b, T032 → T032a/T032b, T055 → T055a/T055b,
T058 → T058a/T058b, T069 → T069a (005)/T069b (006). New in 005: T078, T079, T081.

**Tests**: Requested (Constitution VII). Test tasks precede the implementation they cover and must
fail first. Each quickstart §1 row is covered by at least one test task; existing 004 suites are
re-run unchanged (transaction cases are added alongside, never replacing or editing 004 cases),
except the sanctioned test edits named in their tasks: T023 (`tests/unit/persons/*` types to
`bigint`), T051 (occasions i18n parity keys).

**Gates**:

- **Implementation authorization**: explicit user request before any task; the branch
  `feature/005-transactions` is created/switched only on the user's explicit request.
- **Prerequisite**: 007 complete (its phase gate green; T016 and T076 exist).
- **(touch N)**: task edits an existing module listed in plan §Touches (items 1, 2, 5, 5a, 6, 9).
  Each needs the user's implementation approval, as in 004 (P1).
- **[GATED]**: needs its own separate explicit request each time — builds, emulator/device actions.
  Never inferred from finishing an earlier task or phase.
- **Phase gate**: every phase ends with `npm test` green, baseline **B007** (recorded by 007
  T063-007) included. T063-005 records **B005** for 006.
- No dependency is installed by any task (plan: no new dependency). No Git write by any task.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US1–US5 from spec.md
- Paths are repository-relative
- Glossary: "deleted" (transaction) in spec.md means archived here — one-way `archived_at` (spec P1; server side 006 plan U4)

---

## Phase 1: Setup (Design Docs, Test Helpers)

- [X] T002 [P] Doc-only, before any UI component (Constitution V): in `files/design/DESIGN.md` confirm §14 `MoneyInput` and §15 `TransactionRow` match the props contract in [ui-screens](contracts/ui-screens.md) §New shared components; fill §29 (header title/subtitle/record action, SearchInput + filter action, direction chips `الكل/استلمت/دفعت (n)`, section header + sort note, EmptyState / no-results), §30 (SegmentedControl direction, FormSelector person, FormSelector occasion, Apply / Clear), §31 (amount + currency + direction badge, person row with `الملف` link, occasion or none, date, note card when present, sync badge, primary `تعديل المعاملة`, destructive-outline `حذف المعاملة`) from the exports `transactions_list_canonical` / `transaction_details`, extras per spec P7 (not built: share action, "this month" chip, relative dates, footer quote, "registration date" wording)
- [X] T004 [P] Create `tests/helpers/store004Fixture.ts`: realistic Feature 004 WAL store built with the v1 migration and the 004 `accountStore` API via `tests/helpers/localStoreHarness.ts` (spec FR-025m tests): persons and occasions active/archived, synced, pending and blocked; queued creates, field-scoped edits and archives in every state (pending, in_flight, blocked with each error category); `seq` gaps from confirmed ops; a paused store; a deletion-pending store; `sync_log` rows; cached profile. Exposes a content snapshot (all tables, `sqlite_sequence`, `user_version`) for equality assertions. No real user or test-account device store

**Checkpoint**: helpers ready; no product code changed.

---

## Phase 2: Foundational (blocks all stories)

### 2B Local schema v2 (plan step 2)

- [X] T017 Tests (fail first) in `tests/unit/local/migrations.test.ts`: `runMigrations` accepts a function step in the same exclusive transaction with the same `upgrade_failed` mapping; fresh DB reaches `user_version = 2`; local amount CHECK — insert `0`, `1000000001`, `1.5`, `'abc'` and `'5x'` (non-numeric text) → constraint error, nothing written; `1` and `1000000000` accepted; `outbox.entity` accepts `'transaction'`; indexes `transactions_person_idx`, `transactions_occasion_idx`, `transactions_order_idx`, `outbox_entity_seq_idx` present
- [X] T018 Tests (fail first) in `tests/integration/sync/upgrade-004.test.ts` on the T004 fixture (FR-025a–e, SC-007): identical outbox rows (every column) and order; `sqlite_sequence` ≥ old high-water mark; unique `op_id`, kind/state checks, defaults and index present; persons, occasions, meta, `sync_log`, profile content-equal; forced failure inside the step → `user_version = 1`, content snapshot unchanged, `upgrade_failed`; child-process SIGKILL during the upgrade (pattern of `tests/unit/local/durability.test.ts`) → store fully v1 or fully v2; afterwards the engine sends the preserved ops exactly once in original order (fake backends)
- [X] T019 (touch 1) Implement migration 2 in `src/services/local/schema.ts` per [data-model](data-model.md) §2 and research R3: `transactions` table with `amount_minor integer not null check (typeof(amount_minor) = 'integer' and amount_minor between 1 and 1000000000)`, `sync_state text not null default 'synced' check (sync_state in ('synced','pending','blocked'))`, the three indexes; `outbox_v2` identical to v1 except `entity in ('person','occasion','transaction')`; copy, verify count + both-way `EXCEPT` empty, carry `sqlite_sequence`, drop, rename, recreate `outbox_entity_seq_idx`, verify sequence ≥ old, `user_version = 2`; `SCHEMA_VERSION` (007 T076) becomes 2 automatically; step type `string | ((tx: Db) => Promise<void>)` (depends T017, T018; 007 complete — T016, T076)

### 2D Money and domain (plan step 3, shared parts)

- [X] T022 [P] Tests (fail first) in `tests/unit/lib/money.test.ts` and `tests/unit/lib/balance.test.ts` per quickstart §1 rows Money and BigInt safety: `parseAmount` (`0.01`, `10,000,000.00` ok; empty, `0`, `-5`, `0.001`, `10,000,000.01`, other characters rejected with the matching error kind; Arabic-Indic digits `٠–٩`/`۰–۹` and `,`/`٫` decimal normalized; never rounds); `deriveBalance` returns `bigint` for every input incl. empty (`0n`), 10 000 × max exact, generator of 9 007 200 × `RECEIVED 10⁹` → `9007200000000000n`, near-cancel → `1n` positive, equal → `0n` settled; `formatAmount(9007199254740993n)` → `90,071,992,547,409.93` (en) and the same digits with the ar group separator; `formatAmount(number)` output unchanged vs 004
- [X] T023 (touch 5a, touch 5) Implement in `src/lib/money.ts` string-based `parseAmount` (no floats) and `formatAmount(number | bigint)`; in `src/lib/balance.ts` `deriveBalance(rows: Iterable<…>)` accumulating in `BigInt`, returning `balanceMinor: bigint` (research R9); propagate `balanceMinor: bigint` through `src/features/persons/usePersons.ts`, `src/design-system/PersonRow.tsx`, `src/design-system/BalanceSummary.tsx`, `src/app/(app)/(tabs)/persons.tsx` status/chip logic (bigint comparisons, no `Number` conversion, no JSON serialization) and update `tests/unit/persons/*` types; rendering unchanged for small values (depends T022)
- [X] T024 [P] Tests (fail first) in `tests/unit/transactions/transactionSchema.test.ts` for the rules of [data-model](data-model.md) §3: direction `RECEIVED | PAID` default `RECEIVED`; amount via `parseAmount` 1 ≤ n ≤ 1 000 000 000 with keys `validation.amountRequired`, `amountInvalid`, `amountTooSmall`, `amountTooLarge`, `amountDecimals`; person required (`validation.personRequired`); occasion optional (`null` allowed); date required `YYYY-MM-DD`, default `todayIso()`, future allowed; note trimmed, empty → `null`, ≤ 500 (`validation.noteTooLong`)
- [X] T025 Create `src/types/transactions.ts` (Transaction, direction, create/update inputs) and `src/features/transactions/schemas.ts` (Zod, persons/occasions precedent) per T024 (depends T023, T024)

### 2E Store and hold rule (plan step 3)

- [X] T027a Tests (fail first) in `tests/unit/local/accountStore.test.ts` (cases added, 004 cases unchanged): `writeChange`/`rebase` work on `'transaction'`; `balances()` issues no `sum(` (SQL captured by the `nodeSqliteDb` adapter), returns `Map<personId, { balanceMinor: bigint, status }>` over active rows incl. archived persons, excludes archived transactions, and `JSON.stringify(map.get(personId))` throws on the `bigint` (a bare `Map` serializes to `{}` without throwing); `occasionCounts()` counts active transactions per occasion
- [X] T028a (touch 1) Implement in `src/services/local/accountStore.ts`: `Entity` + `'transaction'`; entity map `transaction: { table: 'transactions', fields: ['person_id','occasion_id','direction','amount_minor','transaction_date','note'] }`; `balances()`; `occasionCounts()` (depends T019, T023, T027a)
- [X] T078 Tests (fail first) in `tests/unit/local/holdRule.test.ts` (FR-018h, SC-014): with person, occasion and transaction ops queued, `nextOps`/`nextAttemptAt` never return or time a `transaction` op; held ops stay `pending` with `attempts = 0` across many engine passes and are counted by `countQueuedOps`; persons/occasions ops sync as in 004 (fake persons/occasions backends); 0 requests concern `transactions`; `pullAll` requests persons and occasions only; the `sendOp` throw on transaction ops (T079) is never hit across every pass (spy/counter asserts 0 calls)
- [X] T079 (touch 1, touch 2) Implement the hold rule: `o.entity <> 'transaction'` AND-ed into `nextOps`/`nextAttemptAt` in `src/services/local/accountStore.ts` with a `// ponytail:` comment (held until 006 replaces it with the waiting predicate); in `src/services/sync/remote.ts` type `TABLES` over `Exclude<Entity, 'transaction'>` and, in `sendOp` (and any helper that indexes `TABLES` by an `Entity`), narrow with an explicit check that **throws** on `op.entity === 'transaction'` (unreachable under the hold rule; T078 asserts it is never hit) so the type check passes; `pullAll` unchanged; 006 T030 removes both (depends T028a, T078)
- [X] T081 Tests (cases added, 004 cases unchanged) in `tests/integration/sync/sign-out.test.ts`, `tests/integration/sync/account-switch.test.ts` and `tests/integration/sync/inactive-removal.test.ts` (FR-026 local, US5 #5): with transactions and held transaction changes in the store — sign-out **keep** keeps them and their queue; sign-out **remove** and inactive removal delete them with the store (file-level path from 007), counts shown before removal include them; account switch never shows or sends another account's transactions and restores them on switching back (depends T028a, T079)
- [X] T032a Add transaction cases to `tests/integration/sync/local-access-boundary.test.ts` (SC-005 locally; 004 cases unchanged) (depends T028a)

**Checkpoint**: transactions stored and queued locally; transaction changes provably never sent.

### 2F Repository, hooks, copy (plan step 4)

- [X] T035 [P] Tests (fail first) in `tests/integration/transactions/crud.test.ts`: create/update/archive through the repository write record + op atomically; update payload = changed fields only; list = active only, ordered `transaction_date desc, created_at desc`; archived references (US4 #3): record with archived person → `errors.personArchived`, values kept; edit amount of a transaction whose person/occasion is archived → saved, payload has no `person_id`/`occasion_id`; edit selecting a different archived person/occasion → refused; occasion → `null` allowed; newly selected person archived while the form is open → refused; storage-full → `errors.storageFull`, nothing written; mutations invalidate transactions, persons, occasions queries
- [X] T036 [P] Tests (fail first) in `tests/unit/transactions/search.test.ts`: match on person name, occasion title and note with the existing `normalizeForSearch` (Arabic-aware); direction / person / occasion filters compose with search; clearing restores the full list; 2 000-row search smoke completes well under 1 s in Jest (SC-004 indicator only; device proof is D5)
- [X] T037 Implement `src/services/transactions/transactionsRepository.ts` over the local store only (create, update, archive, get, list; save-time active-own check of newly selected person/occasion only) (depends T025, T028a, T035)
- [X] T038 [P] Implement `src/features/transactions/search.ts` (reuse persons/occasions search helpers) (depends T036)
- [X] T039 Implement `src/features/transactions/useTransactions.ts`: TanStack Query hooks (list, detail, create, update, archive; query keys per research R10), invalidation of `transactions`, `persons`, `occasions`, sync status; double-tap guard via existing `guardedMutate` (depends T037, T038)
- [X] T040 [P] Create `src/i18n/locales/{ar,en}/transactions.json` with every key of [ui-screens](contracts/ui-screens.md) §"Approved copy (U1) — namespace `transactions`" verbatim; register the namespace in `src/i18n/index.ts`; extend `tests/unit/sync/i18nParity.test.ts` to `transactions` (ar/en parity, `{{n}}` only, no `count` interpolation)
- [X] T055a Tests in `tests/integration/transactions/sync-visibility.test.ts` (FR-023l, US4 #6 local part, US5 #5): held transaction changes appear in the unsynchronized counts (sign-out, account switch, deletion) and the per-record "not synced yet" badge on rows and details (depends T039, T079)

**Checkpoint**: foundation ready — `npm test` green incl. baseline B007. User stories can begin.

---
## Phase 3: User Story 1 — Record a transaction (Priority: P1) 🎯 MVP

**Goal**: record a received or paid transaction for an active person, online or offline.

**Independent Test**: with one person, record a received and a paid transaction online and offline;
both save at once, survive restart, and each queues exactly one held change (FR-018h).

- [X] T041 [US1] Tests (fail first) in `tests/integration/transactions/record-screen.test.tsx` (mock `lucide-react-native` per cerebrum): default direction `استلمت`; switching direction changes only helper text/tone; invalid amount / no person → inline localized error, nothing saved, all values kept (SC-009); double tap on save → one transaction (US1 #10); no active persons → `noPersons.*` with Add person; `?personId=` pre-selects; person picker lists only active persons with relationship (or phone) second line; occasion picker lists only active occasions plus `form.noOccasion`
- [X] T042 [P] [US1] Implement `src/design-system/MoneyInput.tsx` per DESIGN.md §14 and the ui-screens props contract (`value`, `onChangeText`, `direction`, `error?`, `label`, `currency`, `helper`); direction tone `received`/`paid` tokens only; identical layout in both directions; RTL start alignment (cerebrum)
- [X] T043 [US1] Implement `src/features/transactions/TransactionForm.tsx` (PersonForm/OccasionForm precedent, shared by record and edit): FormScreen with close action, SegmentedControl `استلمت/دفعت`, MoneyInput, FormSelector person (OptionList searchable), occasion (`form.noOccasion`), date (DatePickerSheet, default today), NotesCard, primary save; `Keyboard.dismiss()` before any sheet opens (cerebrum bug-034); inline errors under fields (depends T039, T040, T042)
- [X] T044 [US1] Implement route `src/app/(app)/transaction/new.tsx` (`?personId=`): no-persons state, save via `useTransactions`, `toast.saved`, return to caller; no bottom navigation (depends T043)
- [X] T045 [US1] (touch 5) Person Details record CTA in `src/app/(app)/person/[id]/index.tsx`: `persons:details.record` (`سجّل معاملة مع {{name}}` / "Record a transaction with {{name}}", first name) for active persons only → `/transaction/new?personId=`; add the key to `src/i18n/locales/{ar,en}/persons.json` (parity test green)

**Checkpoint**: US1 works offline and online against fakes.

---

## Phase 4: User Story 2 — Balances and history derived from transactions (Priority: P1)

**Goal**: real balances, chips, Person Details history, Occasion Details list and Occasions counts
(FR-030, FR-031).

**Independent Test**: received 1 000 + paid 400 → 600 `عليك` / "You owe" in red; history lists both
newest first; occasion lists both, row count 2; delete the 400 → 1 000; paid 1 500 more → 500
`عنده` / "Owes you" in green.

- [X] T046 [US2] Tests (fail first) in `tests/integration/transactions/balances.test.ts`: the Independent Test sequence above through hooks (balance, status, chip counts agree for list row, chips, sheet and details — FR-013); positive → tone `paid`, negative → `received`, settled neutral, never `warning`, for `PersonRow`, `BalanceSummary` and persons chip/sheet dots; archived person keeps name and balance, no record action; Occasion Details list and `occasionCounts` update after add/edit/delete without manual refresh (US2 #5)
- [X] T047 [P] [US2] Implement `src/design-system/TransactionRow.tsx` per DESIGN.md §15 and the ui-screens props contract (`personName`, `amountMinor`, `direction`, `occasionTitle?`, `date`, `syncState?`, `onPress`): amount via `formatAmount` + currency, direction badge (`استلمت` green / `دفعت` red), metadata `occasion • date` (occasion omitted when none) via `formatCalendarDate`, existing sync badge
- [X] T048 [P] [US2] (touch 5) FR-030 swap: `src/i18n/locales/{ar,en}/common.json` `balance.row.*` / `balance.summary.*` per spec §Copy changes table; status → tone maps in `src/design-system/PersonRow.tsx` and `src/design-system/BalanceSummary.tsx` (positive → `paid`, negative → `received`); segment dots in `src/app/(app)/(tabs)/persons.tsx` (positive → `paid`, negative → `received`); `FILTERS` order unchanged
- [X] T049 [US2] (touch 5) Replace the seams: `src/features/persons/usePersons.ts` `personTransactions()` → `balances()` query (persons list + details); `src/features/occasions/useOccasions.ts` `occasionTransactionCount()` → `occasionCounts()` query; remove both seam functions (depends T046)
- [X] T050 [P] [US2] (touch 5) Person Details history in `src/app/(app)/person/[id]/index.tsx`: real balance summary, history header + count badge `persons:history.count` (`المعاملات: {{n}}`) + `persons:history.sort`, TransactionRows newest first, existing EmptyState; add keys to `persons.json` ar/en (depends T047, T049)
- [X] T051 [P] [US2] (touch 5) Occasions: Occasion Details linked list (title + `occasions:history.count`, TransactionRows newest first, EmptyState) in `src/app/(app)/occasion/[id]/index.tsx`; Occasions row count in `src/app/(app)/(tabs)/occasions.tsx` via `occasions:row.transactions` (`المعاملات: {{n}}`, variable `n`), replacing `transactions_zero/_one/_two/_few/_many/_other` in `occasions.json` ar/en; update `tests/unit/occasions/i18nParity.test.ts` if it names the removed keys (depends T047, T049)

**Checkpoint**: US1 + US2 = recordable, visible, correct ledger.

---

## Phase 5: User Story 5 — *(moved to 006 — cascade discard and Needs Attention; local part covered by 2B, 2E and T055a)*

---
## Phase 6: User Story 3 — Browse and find transactions (Priority: P2)

**Goal**: Transactions tab with search, direction chips and filter sheet.

**Independent Test**: transactions for several persons/occasions listed newest first; search part of
a name or occasion and choose "received" → correct subset; clear → full list.

- [X] T057 [US3] (touch 6) Implement `src/app/(app)/(tabs)/transactions.tsx` per DESIGN.md §29/§30: AppHeader root (title, subtitle, record action), SearchInput + filter action, FilterChips direction with `filter.chip` counts, section header + `list.sort`, TransactionRows (tap → `/transaction/[id]`), BottomSheet filter (SegmentedControl direction, FormSelector person / occasion, Apply / Clear; chips and sheet in sync; filter state in screen state), EmptyState with record action, no-results with one clear-all action; remove the Transactions tab from `comingSoonTabs` in `src/app/(app)/(tabs)/_layout.tsx` (depends T039, T040, T047)

**Checkpoint**: US3 works with search/filter logic proven by T036.

---

## Phase 7: User Story 4 — View, edit and delete a transaction (Priority: P2)

**Goal**: Transaction Details, Edit, Delete (one-way archive).

**Independent Test**: open a transaction, change every field → balances/history/counts follow;
delete after confirming → gone everywhere, one archive op (server arrival: 006 T058b).

- [X] T058a [US4] Tests (fail first) in `tests/integration/transactions/delete.test.ts` (SC-010(a)): deleting a confirmed and an unconfirmed transaction archives it, removes it from list, search, balances, counts; exactly one `archive` op (unconfirmed create + archive → per 004 projection rules); (reaching the server: 006 T058b); no record physically removed; archived transaction cannot be opened for edit (`errors.notFound`)
- [X] T059 [US4] Implement `src/app/(app)/transaction/[id]/index.tsx` per DESIGN.md §31: amount + currency + direction badge, person row with `الملف` → Person Details, occasion or `details.noOccasion`, date, note card when present, existing sync badge, primary `details.edit`, destructive-outline `details.delete` → shared Dialog (`delete.*`) → archive, `toast.deleted`, back; `errors.notFound` for missing/archived; no bottom navigation (depends T039, T058a)
- [X] T060 [US4] Implement `src/app/(app)/transaction/[id]/edit.tsx` reusing `TransactionForm` pre-filled with `form.titleEdit` / `form.saveEdit`; an existing archived person/occasion stays selected and shown with `form.archivedSuffix` until another active one is picked; field-scoped save (depends T043, T059)
- [X] T075 [US3] [US4] Integration tests in `tests/integration/transactions/list-screen.test.tsx` and `tests/integration/transactions/edit-screen.test.tsx` (mock `lucide-react-native` per cerebrum): **list** — direction chips and filter sheet stay in sync both ways (FR-016), Apply / Clear, no-results state offers one action that clears search and filters and restores the full list (US3 #6); **edit/details** — edit form pre-filled with every field and `form.titleEdit`; an archived person/occasion stays selected with `form.archivedSuffix` and archived records are never offered as new choices (US4 #3); delete dialog Cancel → transaction, list and outbox unchanged (US4 #4). Placed after T060 because it covers T057 and T059–T060; numbered T075 so existing IDs stay stable (depends T057, T060)

**Checkpoint**: all 005 stories complete.

---

## Phase 8: Polish, Gated Verification, Wrap-up

### Automated close-out

- [X] T061 (touch 9) Create the tracked, reproducible Hermes `BigInt` harness for D8 (U13): `src/dev/hermesBigIntCheck.ts` (tracked — only `src/dev/DesignSystemPreview.tsx` is gitignored) exporting `runHermesBigIntCheck()` that evaluates, with the expected values as literal constants in the same file: `deriveBalance` over a generator of 9 007 200 × `RECEIVED 10⁹` → `9007200000000000n`, the near-cancel case → `1n` / `positive`, equal totals → `0n` / `settled`, `formatAmount(9007199254740993n)` in en (`90,071,992,547,409.93`) and ar; returns per case `{ name, expected, actual, pass }` plus `engine` (`'hermes'` only when `globalThis.HermesInternal` exists); dev-only route `src/app/dev/hermes-bigint.tsx` that renders `null` unless `__DEV__`, otherwise shows every case, the engine, and an overall PASS/FAIL, and logs one line `HERMES_BIGINT_CHECK <PASS|FAIL> engine=<engine>` with the case results (no user data) for `adb logcat`; reached by deep link `nuqta://dev/hermes-bigint`. Add `tests/unit/lib/hermesBigIntCheck.test.ts` asserting every case passes under Jest — this only keeps the harness's expected values consistent with T022 and is **not** evidence of Hermes compatibility (depends T023)
- [X] T062-005 Copy and design static review: [ui-screens](contracts/ui-screens.md) §Copy review checklist (parity, no `EGP` in Arabic UI, `{{n}}` only, direction vs balance words) and zero hardcoded user-facing strings / semantic tokens only in every new or changed screen (SC-008 static part)
- [X] T063-005 Run `npm run typecheck` (baseline: only `src/dev/DesignSystemPreview.tsx:139`), `npm run lint`, `npm test` (all suites; baseline B007 still passing); record the new passed count as **B005** in this task and in `.wolf/STATUS.md` — it is the phase-gate baseline of the next feature — **Done 2026-12-07: B005 = 783 passed**, 49 skipped (832), 0 failed; typecheck baseline only; lint clean. (007 newer-schema tests switched from literal 2 to `SCHEMA_VERSION + 1`, user-approved.) **Updated after the device pass (2026-12-07): B005 = 784 passed**, 49 skipped (833), 0 failed, run twice. +1 = the D1 navigation regression test in `crud.test.ts`. The T075 Cancel test wait was raised from 0.5 s to 3 s because it flaked under full-suite load. Typecheck: baseline error only. Lint clean.

### Device **[GATED]** (quickstart §3; reference phone OnePlus NE2215, Android 15)

- [X] T068-005 [GATED] Build the 005 dev and release APKs (no native change expected; revert any `package.json` script rewrite by prebuild — cerebrum; no DEV migration needed: pull unchanged, transaction changes held) and obtain the **previous release** APK (007; 004 only if 007 never shipped) for D1 (depends T063-005)
  - **Evidence 2026-12-07 (OnePlus NE2215, adb `6f0d74d8`):**
    - Release: `D:/Android/nuqta-005-apks/nuqta-005-release.apk`, built with `android/gradlew.bat assembleRelease`. It was rebuilt after the device-pass fixes listed under T071 and contains all of them.
    - Debug: `nuqta-005-debug.apk`. No native change, so it loads the 005 JS from Metro.
    - Previous release: `D:/Android/nuqta-007-apks/nuqta-007-release.apk`.
    - No prebuild; `package.json` scripts untouched. No DEV migration.
- [X] T069a [GATED] D1 (previous release → 005 upgrade on a disposable account with queued changes; persons/occasions sync, transaction changes held) (depends T068-005)
  - **PASS 2026-12-07.**
  - Setup: app data cleared first (user-approved). OnePlus blocks `pm clear`, so this was an uninstall. Then a fresh install of the 007 release.
  - Account: sign-up of the disposable `zokavic1+nuqta-005@gmail.com`. DEV email confirmation is ON; the email was confirmed on the phone.
  - Online: created Ali Online, Sara Online and Wedding Online; all synced.
  - Offline: created Omar Offline, edited Ali's relationship to Friend, created Party Offline (birthday). Queue = 3.
  - Installed the 005 release over 007 while still offline. Still signed in; records and the queue of 3 kept.
  - Recorded a transaction offline (Ali, 1,000 received). Queue = 4.
  - Back online: queue dropped to 1. Persons and occasions synced; the transaction is held (FR-018h).
  - Release Persons tab shows Ali 1,000 "عليك" in red.
  - Bug found and fixed: saving from the Record screen landed on Home. Cause: `afterTransactionWrite` invalidated the whole `['sync']` prefix, which reloaded the account store and remounted the tabs. Now only `['sync','status']` is invalidated; regression test in `crud.test.ts`.
  - Evidence: `D:/Android/nuqta-005-evidence/d1_*.png`.
- [X] T071 [GATED] D5 (2 000 transactions seeded through the app's store on a disposable account: list open and search < 1 s; Persons list keeps 004 SC-002; balances render on release; 3 stopwatch-timed record flows (open form → amount → person → save, one online, two offline) each < 20 s, values recorded — SC-001) and D6 (ar-RTL + en-LTR, light + dark: every screen listed in quickstart D6 — Needs Attention dialogs: 006; update-required: 007; DESIGN.md §54, SC-008) (depends T068-005)
  - **PASS 2026-12-07, after fixes.** Release build. Disposable account seeded through the store: 433 persons (pending + outbox creates) and 2,001 transactions (`seed.js`). Final store: 435 persons, 2,005 held transaction ops.
  - **D5 timings.** Measured with a device-side screencap loop stamped with `date +%s.%N`, so values are frame-accurate. Every value below is a maximum over the runs.

    | Step | Before fixes | After fixes | Target |
    |---|---|---|---|
    | Transactions list open | ~3.5 s | 0.65 s | < 1 s |
    | Search while typing | — | 0.67 s | < 1 s |
    | Persons tab first open | — | 0.72 s | SC-002 |
    | Person save → visible in list | ~2.2 s | 0.79 s | SC-002 |

  - Release balances render (D1 screenshot and every D5 run).
  - **SC-001 record flows** (open form → amount → person search + pick → save). Timed by script, not by stopwatch: fixed-coordinate taps with human-like pauses.

    | Run | Network | To save tap | Save toast seen | Target |
    |---|---|---|---|---|
    | 1 | Offline | 5.8 s | ≤ 8.4 s | < 20 s |
    | 2 | Offline | 5.9 s | ≤ 8.6 s | < 20 s |
    | 3 | Online, during the 432-person sync | 5.8 s | ≤ 8.5 s | < 20 s |

    The toast check includes one uiautomator dump of about 2 s. A human stopwatch run is optional.
  - **D5 fixes:**
    - `Intl.NumberFormat` / `DateTimeFormat` are now cached per language in `money.ts` / `dates.ts`; they were built per row.
    - The Transactions and Persons tabs now use `FlatList`; they were `ScrollView` + map.
    - `BottomSheet` is capped at 90 % height and scrolls its content. Before, a 430-person picker pushed the header and search off the screen.
    - `BottomSheet` is wrapped in `KeyboardAvoidingView`. Before, on Android the keyboard covered the picker results.
  - **D6:** ar-RTL and en-LTR, light and dark: transactions list (with the pending-changes banner), filter sheet, record form, details, edit, person details, occasion details. All correct.
  - **Follow-ups, not blocking:**
    - Person Details and Occasion Details are still non-virtualized `ScrollView`s. Occasion Details with 672 linked rows showed a long spinner on the debug build.
    - The grouped `FlatList` rows lose FormGroup's subtle shadow.
    - The en font renders thin; this is the OnePlus font setting, already accepted in 007.
  - Evidence: `D:/Android/nuqta-005-evidence/d5/`, with timing frames `p1`–`p9`, the sheet and keyboard bug shots, and the scripts. Also `d6/{ar-dark,ar-light,en-light,en-dark,en-fix-ltr-recapture}.png`.
- [X] T073 [GATED] **D8 mandatory pre-release**: on the reference phone, dev build (Hermes, same engine as release), open `nuqta://dev/hermes-bigint` (T061) — the screen shows `engine = hermes` and every case PASS (digit-for-digit equal to the expected constants), no crash; record a screenshot and the `HERMES_BIGINT_CHECK PASS engine=hermes` logcat line as evidence; then confirm the release build renders Persons balances (D5). A Jest/Node pass (T061's unit test) is never accepted as D8 evidence. The feature cannot ship without D8 passing (depends T061, T068-005). **Early probe allowed** (R1, separate [GATED] request): right after T061, a dev build may run this same check to prove Hermes `formatAmount(bigint)` / `deriveBalance` before US2 builds on them (T048–T051). 005 builds need no DEV migration (pull unchanged, FR-018h); a build that contains 006's T030 needs 006 T064 first. The early probe does not replace this final pre-release run
  - **PASS 2026-12-07.**
  - Debug build (Hermes) on the reference phone, at `nuqta://dev/hermes-bigint`. The screen shows `PASS engine=hermes` and all 5 cases PASS, with no crash.
  - Logcat: `HERMES_BIGINT_CHECK PASS engine=hermes`, with the case JSON.
  - The release build renders Persons balances (D1 screenshot and the D5 runs).
  - Evidence: `D:/Android/nuqta-005-evidence/d8.png`, `d8_logcat.txt`.

### Wrap-up

- [X] T074-005 Wrap-up: `.wolf/STATUS.md` (005 done section as internal milestone, baseline B005, next quest = 006, reminder: not released without 006), `.wolf/cerebrum.md` learnings, `.wolf/buglog.json` for fixed bugs; tick tasks only with recorded evidence
  - **Done 2026-12-07.**
  - `.wolf/STATUS.md`: 005 marked done as an internal milestone with B005 = 784, the release reminder, and next quest = 006.
  - `.wolf/cerebrum.md`: 005 device learnings.
  - `.wolf/buglog.json`: the 5 device bugs plus the flaky T075 wait, all fixed. Two follow-ups logged as open.
  - Every 005 task is now ticked, each with recorded evidence.
  - Device evidence: under T068-005, T069a, T071 and T073 above, and in `D:/Android/nuqta-005-evidence/`.
    - `d1_*.png`: D1.
    - `d5/`: timing frames `p1`–`p9`, bug shots, scripts.
    - `d6/`: ar/en light/dark montages.
    - `d8.png`, `d8_logcat.txt`: D8.
    - `final_phone_state.png`.

---

## Dependencies & Execution Order

- **Authorization gate**: explicit user authorization of implementation → everything. Branch
  creation is a separate explicit request. (touch N) tasks need implementation approval of that
  touch; [GATED] tasks need their own request each time.
- **Prerequisite**: 007 complete.
- **Phase 1**: T002 before T042, T047, T057, T059 (DESIGN.md first, Constitution V). T004 ∥ T002.
- **Phase 2**: 2B: T017 ∥ T018 (T018 needs T004) → T019. 2D: T022 → T023; T024 → T025. 2E: T027a →
  T028a (needs T019, T023) → T078 → T079; T032a after T028a; T081 after T079. 2F: T035 ∥ T036 → T037 (needs T025,
  T028a), T038 → T039; T040 any time after T025; T055a after T039, T079.
- **US1 (Phase 3)**: needs Phase 2. T041 → T042 → T043 → T044; T045 after T044.
- **US2 (Phase 4)**: needs Phase 2. T046 → T047 ∥ T048 → T049 → T050 ∥ T051, **except** T045 (US1)
  and T050 (US2) both edit `src/app/(app)/person/[id]/index.tsx` and
  `src/i18n/locales/{ar,en}/persons.json`: run them sequentially (T045 → T050).
- **US3 (Phase 6)**: needs Phase 2 + T047. US3 stays before US4: the row tap targets T059's route
  `/transaction/[id]`, which has **no target screen until US4 (T059) lands** — internal checkpoint,
  not releasable. The record action targets T044 (US1).
- **US4 (Phase 7)**: needs Phase 2 + T043. T058a → T059 → T060 → T075 (T075 also needs T057).
- **Phase 8**: T061 after T023 (optional early [GATED] D8 probe right after T061 — see T073);
  T062-005, T063-005 after all stories; [GATED] T068-005 → T069a, T071, T073; T074-005 last.
- **Downstream**: 006 starts after T063-005 (baseline B005).

```text
007 complete → Authorization → Phase 1 (T002, T004)
  → Phase 2: 2B schema v2 → 2E store + hold → 2F repo/hooks/copy   (2D money/domain in parallel)
  → US1 (MVP) → US2 → US3 → US4
  → Phase 8: T061–T063-005 → [GATED] T068-005 → T069a, T071, T073 → T074-005 → 006
```

## Implementation Strategy

1. **Foundation first** (Phases 1–2), after 007.
2. **MVP checkpoint** = Phases 1–3 (record a transaction). Internal checkpoint only — not releasable.
3. Add US2 (balances), then US3, US4.
4. Phase 8 automated close-out, then gated device verification.

**Release rule**: 005 is an **internal milestone and is never released alone**. It releases
**together with 006** in one build, after every 005 phase (incl. D1, D5, D6, D8 — T069a, T071,
T073) and every 006 release gate (006 tasks §Release rule). D8 (T073) is a mandatory pre-release
gate, proven on the reference device under Hermes only. 007 must already be released or ship in the
same build.

## Notes

- Never mark a task `[X]` without recorded evidence (cerebrum 2026-09-16).
- No Git add/commit/push/merge/branch without an explicit request for that exact operation
  (Constitution X).
- `ponytail:` comment required for the hold predicate (T079): held until 006.
- **D1 source build**: D1 needs the previous release APK (007, else 004). If none is stored,
  building one needs a checkout or worktree — a Git operation requiring an explicit user request.
- The D8 harness (T061) is tracked in Git (`src/dev/hermesBigIntCheck.ts`,
  `src/app/dev/hermes-bigint.tsx`); the route renders nothing outside `__DEV__` builds.
