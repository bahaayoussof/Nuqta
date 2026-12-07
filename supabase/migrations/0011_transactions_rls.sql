-- 006-transactions-sync: Row Level Security for transactions (same shape as
-- 0007_occasions_rls.sql). Every policy is scoped to the owner; no sharing.

alter table public.transactions enable row level security;

-- Own rows, active and archived (archived rows still sync and stay readable).
create policy "transactions_select_own"
  on public.transactions
  for select
  using (user_id = (select auth.uid()));

create policy "transactions_insert_own"
  on public.transactions
  for insert
  with check (user_id = (select auth.uid()) and archived_at is null);

-- Only active rows are updatable, so delete (archive) is one-way: no edits, no restore (P1).
create policy "transactions_update_own_active"
  on public.transactions
  for update
  using (user_id = (select auth.uid()) and archived_at is null)
  with check (user_id = (select auth.uid()));

-- No delete policy, on purpose: clients never physically delete a transaction. The only physical
-- removal is account deletion (auth.users → profiles → transactions cascade).
