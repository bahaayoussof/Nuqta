# Implementation Plan: Transactions

**Branch**: `feature/005-transactions` (not created — needs an explicit user request, Constitution X;
Spec Kit context reports `005-transactions` from `.specify/feature.json`) | **Date**: 2026-12-03 |
**Spec**: [spec.md](spec.md)

**Status**: Draft (re-approval needed) — re-scoped by the 2026-12-03 split into 007 / 005 / 006.
**Input**: Feature specification from `specs/005-transactions/spec.md` (Q1/Q2, P1–P9, R1–R5,
FR-025f and clarify 2026-12-03 approved; English `cascade.body` updated 2026-12-03 at user request,
Arabic unchanged).

**Scope after the 2026-12-03 split** (user-approved migration map): 005 **stores and queues**
transactions in the existing per-account store and outbox **without syncing them** — a hold rule
(FR-018h) keeps every queued transaction change unsent until 006 replaces it with the dependency
rule. 005 is an **internal milestone**: it is never released alone and **must release together
with [006 Transactions Sync](../006-transactions-sync/spec.md)**. [007 Local Store Safety](../007-store-safety/spec.md)
is delivered first; 005 relies on its schema detection and removal path. Moved parts are marked
*(moved to 006/007)* where they used to be; IDs are kept.

## Summary

Transactions become the third entity of Feature 004's per-account store — no new store, queue,
engine or endpoint. Locally: schema version 2 adds a `transactions` table and rebuilds `outbox` once
(to admit `entity = 'transaction'`) in one verified, atomic transaction. A one-line hold predicate
keeps transaction changes queued but unsent until 006. UI adds two shared components (`MoneyInput`,
`TransactionRow`), four screens, and makes the reserved Persons/Occasions seams real with derived
balances and counts. Server, sync, cascade discard: 006. Schema detection and removal: 007.

## Technical Context

**Language/Version**: TypeScript (strict) on Expo SDK 57 / React Native 0.86 / React 19.2 (Hermes)

**Primary Dependencies**: existing only — `expo-sqlite ~57.0.4`, `expo-file-system ~57.0.7`,
`expo-crypto`, `@supabase/supabase-js`, TanStack Query, i18next, Zod. **No new dependency.**

**Storage**: device: per-account SQLite (WAL, `synchronous=FULL`), schema v1 → v2. Server: no
change in 005 (migrations 0010/0011 are in 006).

**Testing**: Jest (`jest-expo`) with the `node:sqlite` adapter and real WAL files for fixtures;
child-process kill simulation; fake persons/occasions backends; device re-verification **[GATED]** ([quickstart.md](quickstart.md)).

**Target Platform**: Android-first (reference phone OnePlus NE2215, Android 15, release build;
emulator `Nuqta_API_34` for dev).

**Project Type**: mobile app (Expo Router) + Supabase (no custom server)

**Performance Goals**: 2 000 transactions: list open and search-as-you-type < 1 s; Persons list keeps
004 SC-002 with real balances (SC-004); record flow < 20 s (SC-001).

**Constraints**: money in integer piastres only; each amount 1…10⁹ enforced by the local CHECK
(server CHECK in 006); balances accumulated in `BigInt` (exact for any transaction count, no SQL
`sum()`); the upgrade runs only after 007's detection proves the version supported; transaction
changes never sent before 006; no installs/builds/device actions without approval.

**Scale/Scope**: 1 new local entity (synced by 006); 1 new service module (`transactionsRepository.ts`),
1 feature module, 2 shared components, 4 screens, 1 i18n namespace.

No `NEEDS CLARIFICATION` remains. Open decisions for the user are listed under
[Unresolved decisions](#unresolved-decisions-and-conflicts).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design.*

| Principle | Status | Evidence |
|---|---|---|
| I Spec-Driven | ⏳ | Re-scoped by the split; needs re-approval of spec, plan and tasks and a new analyze before implementation |
| II Simplicity/YAGNI | ✅ | Reuses store, outbox, `deriveBalance`, `formatAmount`, search helpers; the hold rule is one predicate, replaced in 006 |
| III Domain Correctness | ✅ | Integer piastres end to end; string-based parsing, no floats; per-row amount CHECK on the device (server: 006); balance only from `deriveBalance` with `BigInt` accumulation over rows (no SQL `sum()`, no 2⁵³ or int64 ceiling); tests for sign, zero, max, totals beyond 2⁵³ |
| IV Security by Default | ✅ | No server change in 005; transactions live in the per-account store (004 isolation); RLS and ownership FKs arrive with 006, released together |
| V Shared Design System | ✅ | DESIGN.md §14/§15 define `MoneyInput`/`TransactionRow`; built once, reused on 3 screens; all else existing components |
| VI Arabic/RTL | ✅ | `transactions` namespace ar/en + parity test; `{{n}}` counts; `ج.م`; Latin-digit money; formatted dates |
| VII Test Critical Behavior | ✅ | Money, balance, validation, direction, upgrade, hold rule, local counts — each with tests ([quickstart §1](quickstart.md)); detection/removal: 007; dependency, idempotency, cascade: 006 |
| VIII Responsibility Boundaries | ✅ | UI → `features/transactions` hooks → `transactionsRepository` → local store; only `services/sync` talks to Supabase; filter state in screen state |
| IX Scope Discipline | ✅ | Synchronizing transactions is approved in 006 (P2), as IX requires; 005 stores and queues locally and is never released without 006 |
| X Agent Safety | ✅ | No Git write, no install, no migration applied, no device action in planning; `.specify/feature.json` unchanged |

**Touches outside the new modules** (flagged; each needs the user's implementation approval, as in
004; numbering kept):

1. `src/services/local/{schema,accountStore}.ts` — migration step 2, entity map, hold predicate,
   `balances`, `occasionCounts` (detection and removal: 007; waiting/discard: 006).
2. `src/services/sync/remote.ts` — `TABLES` typing plus a `sendOp` throw on transaction ops (unreachable
   under the hold rule; no request, pull unchanged; removed by 006 T030).
5. Persons/Occasions: `usePersons.ts` (`personTransactions` seam → balances query), `useOccasions.ts`
   (count seam), `persons.tsx` (dots), `occasions.tsx` (count-neutral), Person/Occasion Details
   (CTA, history), `PersonRow.tsx`/`BalanceSummary.tsx` (FR-030 tone maps; `balanceMinor: bigint`),
   `common.json`/`persons.json`/`occasions.json`.
5a. Shared money helpers: `src/lib/balance.ts` (`deriveBalance` → `bigint`), `src/lib/money.ts`
   (`formatAmount` accepts `bigint`) — research R9.
6. `src/app/(app)/(tabs)/_layout.tsx` — Transactions tab out of `comingSoonTabs`.
9. Dev-only D8 harness (new files, added to the app's route tree) — `src/dev/hermesBigIntCheck.ts`
   (tracked) and route `src/app/dev/hermes-bigint.tsx` (renders `null` unless `__DEV__`; deep link
   `nuqta://dev/hermes-bigint`) — tasks T061/T073, U13.
**Post-design re-check**: ✅ II–X; I pending re-approval. No new dependency, endpoint, store, queue
or engine. One design deviation from 004 documentation (outbox rebuilt once) is the approved
P4/FR-025, recorded in the spec's Reconciliation table.

## Architecture

```text
UI (screens, MoneyInput, TransactionRow)
  → features/transactions/useTransactions.ts   (TanStack Query, validation via schemas.ts)
     → services/transactions/transactionsRepository.ts   (local store only)
        → services/local/accountStore.ts  (entity 'transaction', balances, counts, hold predicate)
           → services/local/schema.ts (v2)   [007: dbFiles.ts detection before open]
  [006: services/sync — transactions sent and pulled]
```

## Design decisions (detail in [research.md](research.md))

| # | Topic (user item) | Decision |
|---|---|---|
| 3 | Atomic queue-table migration | Function step in `runMigrations`: create `transactions`, `outbox_v2`, copy, verify count + both-way `EXCEPT`, carry `sqlite_sequence`, drop, rename, reindex, `user_version = 2` — one exclusive transaction; failure → rollback → `upgrade_failed` (R3) |
| H | Hold until 006 | `nextOps`/`nextAttemptAt` exclude `entity = 'transaction'`; `TABLES` typed without transactions; pull unchanged (research R-H) |
| 7 | CRUD, search, filters, integration | Repository over the store; Zod schema; search via existing `normalizeForSearch`; direction/person/occasion filters in screen state; seams replaced by `balances()`/`occasionCounts()` queries (R10, R12, R13) |
| 8 | Balances, precision, copy/colors | `parseAmount` string-based; rows → `deriveBalance` accumulating in `BigInt` (returns `bigint`), `formatAmount(number \| bigint)`; FR-030 swaps in `common.json`, `PersonRow`, `BalanceSummary`, `persons.tsx` dots (R9) |
| 9 | Tests + device re-verification | [quickstart.md](quickstart.md) §1–§3 |
| 10 | Copy review | [contracts/ui-screens.md](contracts/ui-screens.md): all copy approved (U1), used verbatim; checklist |
| — | Archived references on edit | Spec US4 #3: unchanged archived reference kept, not re-validated; newly selected must be active; archived never offered (data-model §3) |

## Implementation sequence (input to `/speckit-tasks`)

Each phase ends with `npm test` green (baseline B007 from 007 T063-007) before the next starts.

1. **Design system docs** — DESIGN.md §14/§15 component contracts confirmed, §29/§30/§31 filled from the exports per P7 (doc-only).
2. **Local schema v2** — `runMigrations` function steps; migration 2; realistic 004 fixture builder; upgrade/rollback/kill tests (SC-007). Needs 007 complete.
3. **Domain + store + hold** — `parseAmount`, Zod schema, entity map, hold predicate, `balances()`/`occasionCounts()`; tests.
4. **Repository + hooks** — `transactionsRepository`, `useTransactions`, invalidation; tests.
5. **UI** — `MoneyInput`, `TransactionRow`, Transactions tab, record/edit/details, Persons/Occasions integration, FR-030 swaps, i18n (`transactions` namespace + changed keys) + parity test; Hermes D8 harness.
6. **[GATED] Device** — D1, D5, D6, D8 (no DEV step: pull unchanged).
7. **Wrap-up** — typecheck/lint/full suite (record B005 for 006), STATUS. Not released alone: release with 006.

Governance: no draft of its own; the outbox rebuild is recorded in 006's ADR-028 draft (released together).

## Migration and rollback strategy

| Layer | Forward | Failure / rollback |
|---|---|---|
| Local store v1 → v2 | One exclusive transaction at open, after 007's version detection | Any error (incl. verification) → SQLite rollback → still v1, byte-equivalent content → `upgrade_failed` screen → retried next open; kill/power loss → WAL atomicity → v1 or v2, never between. Never a downgrade path: a v2 store opened by a 004 build is the accepted 007 FR-025j limitation |
| Hold rule | Transaction changes queued, never sent | Nothing to roll back; 006 sends them under the dependency rule |

## Hold and deletion strategy

- **Hold**: transaction changes stay `pending`, unsent, 0 attempts, counted as unsynchronized; the
  004 sync indicator shows them as pending — acceptable only because 005 never ships alone;
  persons/occasions unchanged (FR-018h).
- **Normal delete**: one-way archive, one queued `archive` op, version-guarded, idempotent.

## Testing and device-verification plan

See [quickstart.md](quickstart.md): §1 automated (money, upgrade, hold rule, local counts/badge,
delete, CRUD, isolation, copy parity), §3 device D1, D5, D6, D8 **[GATED]** (D8 = mandatory
pre-release Hermes `BigInt` check), including the 004/007 → 005 upgrade on a disposable account and
SC-004 timing at 2 000 transactions on the reference phone.

## Unresolved decisions and conflicts

"Open" = no approval exists in the spec or in the review conversation; the plan uses the listed
proposal only as a placeholder until the user decides. Nothing open is treated as approved.

| # | Item | Status | Decision still required from the user |
|---|---|---|---|
| U1 | Copy in [contracts/ui-screens.md](contracts/ui-screens.md): `transactions` namespace, validation messages, `sync:*` keys (now in 006 ui-screens), count-neutral `persons:`/`occasions:` keys | **Approved 2026-12-03**, with changes: `form.helperReceived` `سيُسجّل المبلغ كمبلغ مستلَم` / "This will be recorded as received"; `form.helperPaid` `سيُسجّل المبلغ كمبلغ مدفوع` / "This will be recorded as paid"; `delete.body` `ستتم أرشفة هذه المعاملة وإخفاؤها من القوائم والأرصدة.` / "This transaction will be archived and removed from lists and balances." | — (spec US1 #2 and DESIGN.md §14 updated to the same helper strings 2026-12-03; copy consistent) |
| U13 | Exact balances for any number of transactions: integer-piastre storage, local per-row CHECK, no SQL `sum()`, `BigInt` accumulation in shared `deriveBalance` (returns `bigint`) and `formatAmount(number \| bigint)`; no unsafe `Number` conversion, no JSON serialization of balances; no transaction-count limit | **Approved 2026-12-03** | — (Hermes check = mandatory gated device test D8) |
| — | U2, U4–U7, U9, U12 | *(moved to 006 plan)* | |
| — | U3, U8, U10, U11 | *(moved to 007 plan)* | |

No approved product decision was changed. The spec's English `cascade.body` was updated at the
user's request (2026-12-03); Arabic unchanged.

## Project Structure

### Documentation (this feature)

```text
specs/005-transactions/
├── spec.md                 # re-scoped 2026-12-03 (Draft, re-approval needed)
├── plan.md                 # this file
├── research.md             # F5, F15, F16; R3, R9, R10, R12, R13, R-H, R14 (fixture)
├── data-model.md           # local v2, upgrade, validation, derived values
├── contracts/
│   ├── sync-protocol.md    # local store API changes + hold rule (name kept)
│   └── ui-screens.md       # screens, components, approved ar/en copy, review checklist
├── quickstart.md           # validation: automated, device [GATED]
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
src/
├── lib/money.ts                      # + parseAmount (string → piastres); formatAmount(number | bigint)
├── lib/balance.ts                    # deriveBalance: BigInt accumulator, returns bigint, Iterable input
├── services/
│   ├── local/
│   │   ├── schema.ts                 # + migration 2 (function step); SCHEMA_VERSION (from 007) becomes 2
│   │   └── accountStore.ts           # entity, hold predicate, balances, counts
│   ├── sync/remote.ts                # TABLES typing only
│   └── transactions/transactionsRepository.ts   # NEW
├── features/
│   ├── transactions/{schemas,search,useTransactions}.ts   # NEW
│   ├── persons/usePersons.ts         # balances seam
│   └── occasions/useOccasions.ts     # count seam
├── design-system/{MoneyInput,TransactionRow}.tsx   # NEW shared
├── design-system/{PersonRow,BalanceSummary}.tsx    # FR-030 tone maps
├── app/(app)/(tabs)/{transactions.tsx,_layout.tsx,persons.tsx,occasions.tsx}
├── app/(app)/transaction/{new.tsx,[id]/index.tsx,[id]/edit.tsx}   # NEW
├── app/(app)/{person,occasion}/[id]/index.tsx      # history / CTA / list
├── types/transactions.ts             # NEW
├── dev/hermesBigIntCheck.ts          # NEW dev-only D8 harness (tracked; T061, touch 9)
├── app/dev/hermes-bigint.tsx         # NEW dev-only route, null unless __DEV__ (T061, touch 9)
└── i18n/locales/{ar,en}/{transactions.json (NEW),common,persons,occasions}.json

tests/
├── helpers/store004Fixture.ts        # NEW realistic 004 WAL store
├── unit/local/{migrations,holdRule}.test.ts
├── unit/lib/money.test.ts, unit/transactions/*
└── integration/{sync/upgrade-004,transactions/*}.test.ts
```

**Structure Decision**: same single Expo Router app and layering as 001–004. New code in
`services/transactions`, `features/transactions`, two design-system components and four routes;
existing modules change only at the seams listed under Touches.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| One-time outbox table rebuild | SQLite cannot alter a CHECK; FR-018 forbids a second queue | `writable_schema` editing is unsupported and unsafe |
