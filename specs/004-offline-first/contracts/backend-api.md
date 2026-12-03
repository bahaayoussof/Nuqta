# Contract: Backend / API Requirements (004)

No new endpoint, Edge Function, or RPC; the existing `delete-account` function is extended
(§B5). Requirements on the existing Supabase project:

## B1 — Schema (`0008_sync_versioning.sql`)

For `public.persons` and `public.occasions`:

```sql
alter table public.<t>
  add column if not exists version bigint not null default 1,
  add column if not exists last_op_id uuid null;

create or replace function public.bump_version() returns trigger
  language plpgsql security invoker set search_path = '' as $$
begin
  new.version := old.version + 1;
  return new;
end $$;

create trigger <t>_bump_version before update on public.<t>
  for each row execute function public.bump_version();
```

(Outline for review; final SQL is written in the migration task.)

## B2 — Guarantees the client relies on (verified by the live suite)

| # | Guarantee | Test |
|---|---|---|
| G1 | Insert with a client-supplied `id` succeeds for the owner | insert own row with UUID |
| G2 | Second insert with the same `id` returns `23505` (not `42501`), first row unchanged | duplicate insert |
| G3 | After `23505` the owner can `select` the row by id | select after G2 |
| G4 | Every update increments `version` by exactly 1, even if the client sends `version` | update twice, check 1→2→3; send `version: 99` |
| G5 | Update with stale `version` affects 0 rows, status 200, row unchanged | stale update |
| G6 | `last_op_id` is stored and readable by the owner | update + select |
| G7 | Archived rows stay non-updatable (existing policy) incl. `last_op_id` | update archived row → 0 rows |
| G8 | User B cannot see/update/insert-over A's row, including via a known `id` (insert with A's id → error, A's row unchanged) | cross-user |
| G9 | Existing data unchanged by the migration (md5 of pre-existing columns) | apply task |
| G10 | Old app build behavior unaffected (insert without `id`, update without `last_op_id`) | existing suites still pass |

## B3 — Auth

- Session refresh: unchanged supabase-js auto-refresh; refresh-token lifetime/revocation are the
  project's Auth settings (no change). If the project enables refresh-token reuse detection, a
  retried refresh after a lost response could be rejected → `auth_required` (D3 recovery: sign in
  again; no data loss). Recorded as risk K6.
- Account deletion: `delete-account` Edge Function extended per §B5 (deletion record +
  status operation); cascade removes server rows. A confirmed success (`200` or status
  `completed`) stops that account's sync for good; the local data is removed only if the user
  chooses to (ADR-026). The server protocol is unchanged by ADR-026.

## B5 — Account-deletion record and `delete-account` protocol (ADR-025, RB-1a)

Schema: data-model §1b (`0009_account_deletions.sql`). The existing Edge Function
`supabase/functions/delete-account/index.ts` gains a request body and one status operation; no
new function, no client table access.

**Client-generated values (before the request)**: `request_id` = `randomUUID()`;
`secret` = 32 bytes `getRandomBytes` (hex); `verifier` = hex SHA-256(`secret`)
(`digestStringAsync`) — all `expo-crypto`, already installed.

Deployed with `verify_jwt = false`: the project key is `sb_publishable_…`, not a JWT, and the gateway
would refuse `status`. `delete` validates its JWT with the auth server (step 1).

### Operation `delete` — `POST { op: 'delete', request_id, verifier }`, user JWT required

1. Validate the JWT with the auth server (`admin.auth.getUser(token)`, as today) → caller `U`.
   Invalid → `401 unauthorized` (unchanged).
2. Validate input: `request_id` is a UUID, `verifier` is 64 hex chars → else `400`.
3. `insert into account_deletions (request_id, user_id, verifier_hash) values (…, U, verifier)
   on conflict (request_id) do nothing`; then read the row.
4. Row's `user_id ≠ U` (another account's request, or an already-completed one) or
   `verifier_hash ≠ verifier` → `409 conflict` with no further detail.
5. `admin.auth.admin.deleteUser(U)` (as today). The FK nulls `user_id` in the same transaction.
   Error → `500 delete_failed` (the row stays, `user_id` still set → status `not_completed`).
6. Set `completed_at = now()`; `200 { deleted: true }`.

Retrying the same `request_id` while the account exists repeats steps 3–6 for the same row
(idempotent). After success the caller cannot authenticate any more (`401`); the client then
uses `status`, never a second delete.

### Operation `status` — `POST { op: 'status', request_id, secret }`, anon key only

No user session needed, so it works after the account is gone and after the session expired.

1. Validate input shape → else `400`.
2. Read the row by `request_id` (service role).
3. No row, or SHA-256(`secret`) ≠ `verifier_hash` (constant-time compare) →
   `200 { status: 'unknown' }`. Same response, same code path for both, so the endpoint is not
   an oracle for other users' requests.
4. `user_id is null` → `200 { status: 'completed' }`. Set `user_id` younger than the attempt window
   (7 min from `requested_at`, longer than any function can run) → `unknown`: a `delete` may still be
   running, and answering `not_completed` would resume the queue. Older → `not_completed`. A retried
   `delete` refreshes `requested_at` before `deleteUser` (amended 2026-11-02).

The status operation never deletes, never writes, and never returns ids, timestamps, emails or
any account data.

### Guarantees relied on (live suite, gated)

| # | Guarantee |
|---|---|
| G11 | `anon` and `authenticated` roles cannot select/insert/update/delete `account_deletions` (RLS on, no policies, privileges revoked) |
| G12 | Deleting the `auth.users` row (via `deleteUser`) sets the record's `user_id` to `null` in the same transaction; the row survives |
| G13 | `delete` twice with the same `request_id` and verifier deletes once; the second call after success returns `401` (caller gone), and `status` returns `completed` |
| G14 | `delete` with another account's `request_id` → `409`, the other row unchanged |
| G15 | `status` with a wrong secret, a random `request_id`, or another account's `request_id` → `unknown` (indistinguishable from "no row") |
| G16 | `status` works with the anon key only, after the deleted account's session has expired |
| G17 | A failed `deleteUser` leaves the account and its data intact and `status` = `not_completed` |

**Compatibility**: a request without a body (today's client) gets `400`; no backward
compatibility is kept because the app is unreleased and DEV data is development-only.

**Development data**: existing DEV accounts/data are development-only and may be discarded
during testing; migration 0009 adds an empty table and needs no data migration. Applying it and
deploying the changed function are gated tasks (tasks.md).

## B4 — Not required

- No server-side change log, no tombstones (no hard deletes), no `updated_at` cursor (full pull).
- No device registry (single-device policy D1 is enforced by version checks).
