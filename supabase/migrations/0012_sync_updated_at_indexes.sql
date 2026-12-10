-- Incremental pull: after its first full pull, the app asks only for rows changed since the newest
-- one it saw (`updated_at >= since`, keyset pages by `id`). These indexes let that filter read only
-- the changed rows of the caller (RLS adds `user_id = auth.uid()`), not every row of the account.
-- Additive only: no column, policy or trigger changes. `updated_at` is already set on every update
-- by the `*_set_updated_at` triggers (0003, 0006, 0010), and rows are never deleted (archive is an
-- update), so a changed row always has a newer `updated_at`.
--
-- Not applied by the app or its tests. Apply with the project's usual migration process. On a large
-- table, `create index concurrently` (outside a transaction) avoids blocking writes while it builds.
--
-- Rollback (not executed):
--   drop index if exists public.persons_user_updated_at_idx;
--   drop index if exists public.occasions_user_updated_at_idx;
--   drop index if exists public.transactions_user_updated_at_idx;

create index if not exists persons_user_updated_at_idx
  on public.persons (user_id, updated_at);

create index if not exists occasions_user_updated_at_idx
  on public.occasions (user_id, updated_at);

create index if not exists transactions_user_updated_at_idx
  on public.transactions (user_id, updated_at);
