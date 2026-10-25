# Contract: `occasions` Row Level Security

Database-boundary authorization for `public.occasions` (Constitution IV, `specs/security.md`,
research R2). Implemented in `supabase/migrations/0007_occasions_rls.sql`. Same pattern as
`002-persons/contracts/rls-policies.md`, using `(select auth.uid())`.

`alter table public.occasions enable row level security;`

| Policy | Command | `using` | `with check` |
|---|---|---|---|
| `occasions_select_own` | select | `user_id = (select auth.uid())` | — |
| `occasions_insert_own` | insert | — | `user_id = (select auth.uid()) and archived_at is null` |
| `occasions_update_own_active` | update | `user_id = (select auth.uid()) and archived_at is null` | `user_id = (select auth.uid())` |
| *(none)* | delete | — | — |

Select includes archived rows on purpose: future transactions must still resolve an archived
occasion's title (spec FR-022). The app's list query filters `archived_at is null` itself.

## Guarantees (each verified by `tests/integration/occasions/rls-isolation.test.ts`)

| # | Actor / action | Expected |
|---|---|---|
| G1 | User A selects occasions | Only A's rows (active and archived) |
| G2 | User B selects A's occasion by id | 0 rows |
| G3 | User B updates or archives A's occasion | 0 rows affected; A's row unchanged |
| G4 | User B inserts with `user_id` = A | rejected (RLS violation, `42501`) |
| G5 | User A inserts with no `user_id` | row owned by A (column default) |
| G6 | User A inserts with `archived_at` set | rejected |
| G7 | User A updates `user_id` to B on own row | rejected |
| G8 | User A deletes own occasion | 0 rows deleted (no delete policy) |
| G9 | User A archives own active occasion, then edits or un-archives it | archive succeeds; the later update affects 0 rows; row still selectable by A |
| G10 | Anonymous (no session) selects / inserts | 0 rows / rejected |
| G11 | User A inserts an empty, `' padded '` or 101-char title, or a 501-char notes | rejected by check constraint |
| G12 | User A inserts `type = 'graduation'` or no type; then a valid row with each of the six types, a date and notes | invalid → rejected by check / not-null; valid rows round-trip unchanged (`occasion_date` returned as `YYYY-MM-DD`) |

Test rows cannot be deleted by clients; the suite archives what it creates (same as Persons).

## Out of this contract

Account deletion cascade (`auth.users` → `profiles` → `occasions`) runs in the existing
`delete-account` Edge Function with the service role and is not changed by this feature. No
service-role key is used by the app or these tests.
