# Contract: Backend API — Transactions Sync (006)

Moved from 005 (2026-12-03 split); content unchanged.

Extends [004 backend-api](../../004-offline-first/contracts/backend-api.md). No new endpoint, RPC,
Edge Function or custom backend: transactions use PostgREST under RLS like persons/occasions.
Migrations are **written, not applied**; applying to DEV, live tests and Advisors are gated
user-approved steps.

## Migrations

| File | Content |
|---|---|
| `supabase/migrations/0010_create_transactions.sql` | `unique (id, user_id)` on persons and occasions; `public.transactions` (data-model §1) with `user_id → profiles (id) on delete cascade` and the two composite FKs `NO ACTION`; indexes; `moddatetime` + `bump_version` triggers; table comment (delete = archive, P1); rollback block in header |
| `supabase/migrations/0011_transactions_rls.sql` | RLS enable; `transactions_select_own`, `transactions_insert_own` (`user_id = auth.uid() and archived_at is null`), `transactions_update_own_active`; no delete policy |

## Guarantees (testable; numbering continues 004's G1–G17)

| # | Guarantee | Test |
|---|---|---|
| G18 | A user reads/inserts/updates only own transactions; anon gets nothing | live RLS isolation (disposable users) |
| G19 | Insert/update referencing another user's person or occasion → `23503`; a missing id → `23503` | live |
| G20 | Referencing an **archived** own person/occasion is accepted (P6) | live |
| G21 | `version` increments on every update; a client-sent `version` is overwritten | live |
| G22 | **Server-enforced**: an archived transaction cannot be updated at all — no edit, no restore (`archived_at := null`), no re-archive — by RLS `update using (… and archived_at is null)`, whatever filters the client sends | live: update of an archived own row with **no** version filter affects 0 rows; row unchanged |
| G23 | No client delete: `delete` affects 0 rows | live |
| G24 | Account deletion removes the user's transactions with persons/occasions in one cascade: `transactions.user_id → profiles on delete cascade`; persons/occasions `user_id → profiles on delete cascade` (unchanged); composite FKs `NO ACTION` (data-model §1, research R7) | live, extends `tests/integration/auth/account-deletion.test.ts`: user with persons, occasions and transactions (incl. one per archived person/occasion) → deletion succeeds, 0 rows left in all three |

**Server vs client guarantees.** The server enforces only ownership (RLS + composite FKs), the
archived-row lock (G22), constraints (G25), uniqueness (G26) and the trigger-managed `version`
(G21). The **version guard is a client protocol rule**, not a server rule: RLS does not require a
`version` filter, and a request without one would overwrite a newer row. The client guarantee
(C1) is: every update/archive `sendOp` sends `.eq('version', base).is('archived_at', null)` with
`base` = the record's last confirmed `server_version`, and treats 0 affected rows as "not applied"
→ 004 reconciliation read (confirmed / `archived_remotely` / `conflict` / `not_found`).

| # | Client guarantee | Test |
|---|---|---|
| C1 | Stale-version update/archive is never applied; outcome reconciled by `last_op_id`/version/`archived_at` | unit/integration with the fake backend (`conflict.test.ts`, `idempotency.test.ts`, `keep-mine.test.ts` parametrized over `transaction`); request-shape assertion on every update/archive |
| C1-live | The guarded request shape behaves as expected against real PostgREST: stale `version` → 0 rows; current `version` → 1 row, `version` + 1 | live (part of the `0010` group). Proves the filter works, **not** that the server enforces it |
| G25 | Check constraints: `amount_minor` 1…1 000 000 000, direction set, note rule → `23514` | live |
| G26 | Duplicate client id → `23505`; a lost-response retry of a create yields one row | live, `-t "0010"` group |

## Pull

Each table is read independently in pages `select(cols).order('id').gt('id', last).limit(1000)`
until a page returns **zero rows** ([sync-protocol §Full pull](sync-protocol.md#full-pull-fr-024-research-r8)).
Required because the hosted `max_rows` truncates an unpaged select silently (research F9); a
short page never ends the table, so correctness does not depend on `max_rows` being 1 000.
**Record** (read-only, gated with the other DEV steps): the project's Data API "Max rows" setting —
informational; automated tests cover a cap below the page size.

## Advisors (gated)

After applying 0010/0011 on DEV: security + performance Advisors; expected clean except the
pre-existing items recorded in STATUS (004 T054).
