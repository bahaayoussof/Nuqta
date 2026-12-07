---

description: "Task list for 006 Transactions Sync"
---

# Tasks: Transactions Sync

**Input**: Design documents from `specs/006-transactions-sync/` — [plan.md](plan.md), [spec.md](spec.md),
[research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/)
([sync-protocol](contracts/sync-protocol.md), [backend-api](contracts/backend-api.md),
[ui-screens](contracts/ui-screens.md)), [quickstart.md](quickstart.md),
[governance-drafts.md](governance-drafts.md)

**Status**: Draft (new) — split from 005 tasks on 2026-12-03; not approved. No task may start until
the user explicitly authorizes implementation.

Split from `specs/005-transactions` on 2026-12-03 (user-approved migration map). Requirement, decision, research and task IDs are kept from 005 for traceability; new tasks are numbered T076+.

**Tests**: Requested (Constitution VII). Test tasks precede the implementation they cover and must
fail first. Each quickstart §1 row is covered by at least one test task; existing 004 suites are
re-run unchanged (transaction cases are added alongside), except the sanctioned edit in T006 (fake
backends gain paging).

**Gates**:

- **Implementation authorization**: explicit user request before any task; the branch
  `feature/006-transactions-sync` is created/switched only on the user's explicit request.
- **Prerequisite**: 007 and 005 complete (their phase gates green).
- **(touch N)**: task edits an existing module listed in plan §Touches (items 1, 2, 4, 7, 8).
- **[GATED]**: needs its own separate explicit request each time — governance application, DEV
  database (restore, migrations, live tests, Advisors), builds, emulator/device actions.
- **Phase gate**: every phase ends with `npm test` green, baseline **B005** (recorded by 005
  T063-005) included. T063-006 records **B006**.
- No dependency is installed by any task. No Git write by any task.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: parallelizable (different files, no dependency on incomplete tasks)
- **[Story]**: US5 (numbering kept from 005)
- Paths are repository-relative

---

## Phase 1: Setup

- [ ] T001-006 [GATED: separate explicit authorization; ADR-028 text must be approved first] Apply [governance-drafts.md](governance-drafts.md) §2–§4 verbatim: ADR-028 to `specs/decisions.md` (status `Accepted` only if the user approved the text when authorizing this task, else `Proposed`), §3 addition to `specs/architecture.md`, §4 additions to `specs/product.md` and `specs/security.md`. §1: no constitution change
- [ ] T005 [P] Create `tests/helpers/fakeTransactionsBackend.ts` on the `fakePersonsBackend.ts` pattern (shared `fakeFailures.ts`): client `id` on insert, duplicate id → `23505`, unknown or other-user `person_id`/`occasion_id` → `23503`, `version` starts 1 and +1 per update (client value ignored), `last_op_id` stored, `.eq('version', n)` and `.is('archived_at', null)` filters, archived row never updatable (G22), `applyThenDrop()`, `bumpBehind(id, fields)`, `failNext(...)`, request recorder with each update's column set
- [ ] T006 [P] Extend `tests/helpers/fakePersonsBackend.ts`, `tests/helpers/fakeOccasionsBackend.ts` and T005's backend with PostgREST paging: `order('id')`, `gt('id', x)`, `limit(n)` and a configurable `maxRows` cap that silently truncates a page (research F9/R8); existing persons/occasions suites unchanged and green

## Phase 2: Server migrations — written, NOT applied

- [ ] T020 [P] Write `supabase/migrations/0010_create_transactions.sql` per [data-model](data-model.md) §1 and [backend-api](contracts/backend-api.md): `alter table persons add constraint persons_id_user_id_key unique (id, user_id)`, same `occasions_id_user_id_key`; `public.transactions` with `user_id uuid not null default auth.uid() references profiles (id) on delete cascade`, composite FKs `(person_id, user_id) → persons (id, user_id)` and `(occasion_id, user_id) → occasions (id, user_id)` `NO ACTION`, `check (direction in ('RECEIVED','PAID'))`, `check (amount_minor between 1 and 1000000000)`, `check (note is null or (note = btrim(note) and char_length(note) between 1 and 500))`, `version bigint not null default 1`, `last_op_id uuid null`; indexes `transactions_user_id_idx`, `transactions_person_idx`, `transactions_occasion_idx`; `moddatetime` + `public.bump_version()` triggers; table comment (delete = archive); rollback block in header. NOT applied
- [ ] T021 [P] Write `supabase/migrations/0011_transactions_rls.sql` (shape of `0007_occasions_rls.sql`): RLS enabled; `transactions_select_own`; `transactions_insert_own` (`user_id = auth.uid() and archived_at is null`); `transactions_update_own_active` (`using (own and archived_at is null) with check (own)`); no delete policy. NOT applied

## Phase 3: Store and sync for transactions

- [ ] T026 [P] Tests (fail first) in `tests/unit/local/outboxStates.test.ts` (new): `markInFlight` on a `pending` op → `true`, `attempts + 1`; on an `in_flight`, `blocked` or deleted op of a person, an occasion and a transaction → `false`, row unchanged; `markWaiting` on `in_flight` → `pending`, `attempts − 1`, `last_error` null, `next_attempt_at` unchanged; second call / on `pending` → 0 rows, attempts unchanged; attempts never negative; `waitingOn` and the `nextOps`/`nextAttemptAt` predicate per [sync-protocol](contracts/sync-protocol.md) §Effective references (payload key → snapshot → local fallback; ref with no local row not waiting; `occasion_id = null` never waits)
- [ ] T027b Tests (fail first) in `tests/unit/local/accountStore.test.ts` (cases added, 004 and 005 cases unchanged): `applyPull`/`confirm`/`resolveKeepMine`/`resolveUseSaved` work on `'transaction'`; `locate` and `initialize` cover persons, occasions, transactions; `server_snapshot.person_id` unchanged after `writeChange`/`rebase` re-points (E2 store level)
- [ ] T028b (touch 1) Implement in `src/services/local/accountStore.ts`: `SyncErrorCategory` + `'dependency_missing'`, `'id_collision'`; `locate`/`initialize` iterate three entities; waiting predicate (`json_extract(payload)` over `server_snapshot`) **replaces 005's hold predicate (T079)**, applied after the unchanged head-op rule in `nextOps`/`nextAttemptAt`; `waitingOn(op)`; `markInFlight` conditional on `seq` + `state = 'pending'` returning boolean (U6); `markWaiting` (depends T026, T027b; 005 complete)
- [ ] T029 [P] Tests (fail first) in `tests/unit/sync/remote.test.ts`: transaction create/update/archive request shapes with `TRANSACTION_COLUMNS` + `version, last_op_id`; every update/archive carries `.eq('version', base).is('archived_at', null)` (C1); `23503` → `blocked('dependency_missing')`; transaction create `23505` + row not visible → `blocked('id_collision')`, person/occasion in the same situation → unchanged 004 `server_error`; paging per quickstart §1 row Pull paging (cap 3 < page 1 000; 2 345 rows; exactly 1 000 and 2 000 rows end on an empty page; 0 rows → one empty page; failure on page 3 of transactions → pull fails, `initialize`/`applyPull` never called, store unchanged; independent cursors per table; repeated id → failure, no write)
- [ ] T030 (touch 2) Implement in `src/services/sync/remote.ts`: `TABLES.transaction` + `TRANSACTION_COLUMNS`, `23503` and `id_collision` classification, removes 005's narrowed typing (`TABLES` keyed by `Exclude<Entity, 'transaction'>`) and 005's `sendOp` throw on transaction ops (005 T079) — `TABLES` keyed by `Entity` again; keyset-paged `pullAll` over persons, occasions, transactions (`order('id')`, `gt` last id, request 1 000, table ends only on an empty page, all pages of all tables before any write); `// ponytail:` comment for the full (paged) pull ceiling (depends T006, T028b, T029)
- [ ] T031 [P] Tests (fail first) in `tests/integration/sync/dependencies.test.ts`: scenarios S1–S5 and E1–E4 of quickstart §1 row Dependencies, each with an unrelated person/occasion/transaction op syncing meanwhile; dependency blocked → transaction ops wait indefinitely, attempts byte-equal across many passes; `23503` while still waiting → `markWaiting`, op with `attempts = 2` back to 2; `23503` with dependencies confirmed → blocked `dependency_missing`; in `tests/unit/sync/syncEngine.test.ts` add: `markInFlight` → `false` ⇒ 0 requests for that op
- [ ] T080 Tests (fail first) in `tests/integration/sync/dependencies.test.ts` (US5 #14, case "held by 005"): a store upgraded and used under 005's hold rule (T004-style v2 store with queued transaction creates/edits/archives, some on persons/occasions created offline and still unconfirmed, interleaved with person/occasion ops) is opened with 006's waiting predicate in place: every previously held transaction op is sent in original `seq` order, each exactly once (fake backends T005/T006); ops whose dependency is unconfirmed wait with `attempts` unchanged and are sent after confirmation; unrelated person/occasion ops unaffected; no held op is lost or re-numbered (depends T005, T006, T031 — same file, run after it)
- [ ] T032b Add transaction cases alongside the 004 cases in `tests/integration/sync/idempotency.test.ts`, `conflict.test.ts`, `keep-mine.test.ts` (FR-019a–f, SC-006: lost response on create/edit/delete → one server effect; false conflict → conflict, Keep mine re-applies absolute values, no doubled amount; edit of a transaction already deleted on the server → needs attention ("deleted elsewhere", FR-019d), delete of one → confirmed; U9 `id_collision` blocked, never re-created under another id)
- [ ] T033 (touch 2, touch 4) Implement in `src/services/sync/syncEngine.ts`: send only when `markInFlight` returned `true`; `blocked('dependency_missing')` + `waitingOn(op)` → `markWaiting`, else `markBlocked`; pull applies three tables; in `src/features/sync/useSyncEngine.ts` `onChange` and issue actions invalidate `persons`, `occasions`, `transactions` and `['sync','issues',userId]` (depends T028b, T030, T031, T032b)
- [ ] T034 Re-run unchanged the 004 sync regression list of quickstart §1 row "004 sync regression (U6)" (`tests/unit/sync/{syncEngine,backoff,sync-log,syncIssueView,syncIndicator}.test.ts`, `tests/unit/local/accountStore.test.ts`, `tests/integration/sync/{ordering,offline-crud,idempotency,conflict,keep-mine,large-queue,reconcile,record-sync-state,sync-issues,sync-trigger,validation-block}.test.ts`) → all green with no edit to any 004 case (depends T033)

**Checkpoint**: transactions sync end to end against fakes; dependency rule and attempt accounting
proven; 005's held changes are sent under the waiting rule.

---

## Phase 4: User Story 5 — Every offline-first guarantee (Priority: P1)

**Independent Test**: offline add person + occasion, record two transactions (one linked), edit one,
delete another; online → server equals device, no duplicates, nothing rejected (fake backends).
A never-confirmed person with never-confirmed dependents is discarded only through the cascade
confirmation; with a confirmed dependent the discard is refused.
- [ ] T052 [P] [US5] Tests (fail first) in `tests/integration/sync/cascade-discard.test.ts` (SC-010(b)), for a person and for an occasion: every FR-022b case (no dependents → `simple`; all dependents never-confirmed incl. archived ones and ones referencing X only through a queued edit → `cascade` with correct `n`; any confirmed dependent → `refused`; eligibility changed before confirm → `DiscardChangedError`, nothing changed); injected failure mid-operation → 100% records and ops unchanged; confirmed and unrelated records/ops (incl. the other reference of a dependent) never removed; remaining `seq` unchanged; U7: exactly one `sync_log` row per removed record, `outcome = 'discarded'`, ids/entity/kind only; refused/failed → 0 new log rows
- [ ] T053 [P] [US5] Tests (fail first) in `tests/integration/sync/discard-race.test.ts` (two `node:sqlite` connections on one WAL file, explicit `BEGIN EXCLUSIVE`/`COMMIT`): orderings (a)–(d) of quickstart §1 row "Discard vs send race", each followed by the all-or-nothing, order and unrelated-record assertions
- [ ] T054 [US5] (touch 1) Implement `discardPlan(entityId)` and `discard(entityId, expected?)` in `src/services/local/accountStore.ts` per [data-model](data-model.md) §5 and [sync-protocol](contracts/sync-protocol.md) §Discard vs send: write lock taken before the re-read (existing `inTx`), explicit in-flight rejection first, plan re-compare (kind + sorted dependent ids), atomic delete of X + dependents (records and ops), `discarded` log rows; without `expected` → 004 behavior (depends T052, T053)
- [ ] T055b [US5] Tests (fail first) in `tests/unit/sync/syncIssueView.test.ts` and `tests/integration/sync/sync-issues.test.ts` (cases added): transaction card title = person name + amount; `dependency_missing` → `reason.dependencyMissing` with Edit / Discard; `id_collision` → `reason.idCollision` with Discard only (no Retry); discard of a never-confirmed person/occasion opens `simple` (`discard.*`), `cascade` (`cascade.title*`/`body`/`confirm`, Cancel default), `refused` (`cascade.refused`, only `status.close`), `changed` (`cascade.changed`), failure (`cascade.failed`) Also assert: after a cascade discard the `transactions`, `persons` and `occasions` queries refresh so balances and counts update immediately (FR-022f); transaction changes appear in the sync indicator and, when blocked, in Needs Attention (FR-023, US5 #13).
- [ ] T056 [US5] (touch 4) Implement Needs Attention changes in `src/features/sync/useSyncIssues.ts` and `src/app/(app)/sync-issues.tsx` per T055b; add `sync` keys `cascade.*`, `reason.dependencyMissing`, `reason.idCollision`, `field.amount_minor` … `field.note`, `entity.transaction` to `src/i18n/locales/{ar,en}/sync.json` verbatim from spec §Copy and [ui-screens](contracts/ui-screens.md) (depends T054, T055b) Invalidate the `transactions`, `persons` and `occasions` queries after a cascade discard (FR-022f).
- [ ] T058b [US5] Tests in `tests/integration/transactions/delete.test.ts` (sync cases, fake transactions backend T005): a locally archived transaction, confirmed and unconfirmed (create + archive per 004 projection rules), reaches the fake server as an archived row exactly once (SC-010(a-server)) (depends T033)

**Checkpoint**: all 006 stories complete.

---

## Phase 5: Polish, Gated Verification, Wrap-up

- [ ] T062-006 Copy and design static review for the new `sync` keys and Needs Attention cards: [ui-screens](contracts/ui-screens.md) §Copy review checklist; zero hardcoded user-facing strings / semantic tokens only
- [ ] T063-006 Run `npm run typecheck` (baseline: only `src/dev/DesignSystemPreview.tsx:139`), `npm run lint`, `npm test` (all suites; baseline B005 still passing); record the new passed count as **B006** in this task and in `.wolf/STATUS.md` — it is the phase-gate baseline of the next feature

### Live DEV **[GATED]** (DEV is currently paused; quickstart §2)

- [ ] T064 [GATED] Restore DEV if paused; apply `0010_create_transactions.sql` then `0011_transactions_rls.sql` via MCP `apply_migration`; verify by catalog reads only (table, constraints, FKs `NO ACTION`/`CASCADE`, unique `(id, user_id)` on persons/occasions, triggers, RLS on, three policies, no delete policy); md5 of pre-existing persons/occasions columns unchanged; no impersonating `execute_sql` (cerebrum). Must precede any device run of a build containing Phase 2 sync code
- [ ] T065 [GATED] Live tests for G18–G23, G25, G26 and C1-live in `tests/integration/transactions/rls-isolation.test.ts` using `tests/helpers/liveSyncGuarantees.ts`, disposable users only, cleanup verified (0 users, 0 rows); run `npm run test:integration -- -t "0010"` (depends T064)
- [ ] T066 [GATED] G24: extend `tests/integration/auth/account-deletion.test.ts` — user with persons, occasions, transactions (incl. one on an archived person and one on an archived occasion) → deletion succeeds, 0 rows in all three; run the live account-deletion suite (depends T064)
- [ ] T067 [GATED] Security + performance Advisors after 0010/0011 (expected clean except items recorded for 004 T054); record the Data API "Max rows" value (U2, informational, read-only) (depends T064)

### Device **[GATED]**

- [ ] T068-006 [GATED] Build the 006 (= 005 + 006) dev and release APKs (no native change expected; revert any `package.json` script rewrite by prebuild — cerebrum) (depends T063-006, T064)
- [ ] T069b [GATED] D2 (offline person + occasion + 2 transactions, edit, delete → reconnect; server = device, SC-002) and D6-006 (Needs Attention transaction cards and cascade dialogs, ar-RTL/en-LTR, light/dark) (depends T068-006)
- [ ] T074-006 Wrap-up: `.wolf/STATUS.md` (006 done section, baseline B006, joint 005 + 006 release notes), `.wolf/cerebrum.md` learnings, `.wolf/buglog.json` for fixed bugs; tick tasks only with recorded evidence

---

## Dependencies & Execution Order

- **Authorization gate**: explicit user authorization of implementation → everything.
- **Prerequisite**: 007 and 005 complete.
- **Phase 1**: T001-006 [GATED] independent (docs only); T005 ∥ T006.
- **Phase 2**: T020 ∥ T021 — any time; files only.
- **Phase 3**: T026 ∥ T027b → T028b; T029 → T030 (needs T006, T028b); T031 → T080 (same file `dependencies.test.ts`, sequential) ∥ T032b → T033 (needs T028b, T030) → T034.
- **Phase 4**: T052 ∥ T053 → T054 → T055b → T056; T058b after T033.
- **Phase 5**: T062-006, T063-006 after Phase 4. T064 before T065–T067 and before **any** device run (T068-006, T069b). T074-006 last.

## Implementation Strategy

1. Server migrations written, then store + sync, then cascade discard and Needs Attention.
2. Gated live DEV, then gated device checks.

**Release rule**: 006 releases **together with 005** (one build). All 005 and 006 phases are
required, including T001-006 (ADR-028 recorded; `Accepted` or `Proposed`), T065–T067, 005's D1, D5,
D6, D8 and 006's D2, D6-006. 007 must already be released or ship in the same build.

## Notes

- Never mark a task `[X]` without recorded evidence (cerebrum 2026-09-16).
- No Git add/commit/push/merge/branch without an explicit request for that exact operation
  (Constitution X).
- `ponytail:` comment required for the known ceiling: full (paged) pull (T030).
- **DEV before device**: once T030 ships, `pullAll` reads `transactions`; a device build against a
  DEV without 0010 fails first-time setup and every pull (cerebrum 2026-10-22). Hence T064 before
  T068-006.
