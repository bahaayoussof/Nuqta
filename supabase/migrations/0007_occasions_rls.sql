-- 003-occasions: Row Level Security for occasions.
-- See specs/003-occasions/contracts/rls-policies.md — every policy is scoped to the owner, with no
-- role/group-based sharing.

alter table public.occasions enable row level security;

-- Own rows, active and archived: archived titles must still resolve wherever records reference
-- them (FR-022).
create policy "occasions_select_own"
  on public.occasions
  for select
  using (user_id = (select auth.uid()));

create policy "occasions_insert_own"
  on public.occasions
  for insert
  with check (user_id = (select auth.uid()) and archived_at is null);

-- Only active rows are updatable, so archiving is one-way: no edits and no restore once
-- archived_at is set (spec Q1).
create policy "occasions_update_own_active"
  on public.occasions
  for update
  using (user_id = (select auth.uid()) and archived_at is null)
  with check (user_id = (select auth.uid()));

-- No delete policy, on purpose: clients can never physically delete an occasion (spec Q1). The
-- only physical removal is account deletion, which cascades auth.users → profiles → occasions
-- (ADR-016).
