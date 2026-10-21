# Contract: `persons` Row Level Security

Database-boundary authorization for `public.persons` (Constitution IV, `specs/security.md`,
research R2). Implemented in `supabase/migrations/0004_persons_rls.sql`. Same style as
`001-authentication/contracts/rls-policies.md`, using `(select auth.uid())`.

`alter table public.persons enable row level security;`

| Policy | Command | `using` | `with check` |
|---|---|---|---|
| `persons_select_own` | select | `user_id = (select auth.uid())` | — |
| `persons_insert_own` | insert | — | `user_id = (select auth.uid()) and archived_at is null` |
| `persons_update_own_active` | update | `user_id = (select auth.uid()) and archived_at is null` | `user_id = (select auth.uid())` |
| *(none)* | delete | — | — |

## Guarantees (each verified by `tests/integration/persons/rls-isolation.test.ts`)

| # | Actor / action | Expected |
|---|---|---|
| G1 | User A selects persons | Only A's rows (active and archived) |
| G2 | User B selects A's person by id | 0 rows |
| G3 | User B updates or archives A's person | 0 rows affected; A's row unchanged |
| G4 | User B inserts with `user_id` = A | rejected (RLS violation) |
| G5 | User A inserts with no `user_id` | row owned by A (column default) |
| G6 | User A inserts with `archived_at` set | rejected |
| G7 | User A updates `user_id` to B on own row | rejected |
| G8 | User A deletes own person | 0 rows deleted (no delete policy) |
| G9 | User A archives own active person, then edits or un-archives it | archive succeeds; the later update affects 0 rows |
| G10 | Anonymous (no session) selects/inserts | 0 rows / rejected |
| G11 | User A inserts an empty/101-char name or `12ab` phone | rejected by check constraint |

## Out of this contract

Account deletion cascade (`auth.users` → `profiles` → `persons`) runs in the existing
`delete-account` Edge Function with the service role and is not changed by this feature.
