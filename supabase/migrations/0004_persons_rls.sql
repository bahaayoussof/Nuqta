-- 002-persons: Row Level Security for persons.
-- See specs/002-persons/contracts/rls-policies.md — every policy is scoped to the owner, with no
-- role/group-based sharing.

alter table public.persons enable row level security;

-- Own rows, active and archived: archived names must still resolve wherever records reference them.
create policy "persons_select_own"
  on public.persons
  for select
  using (user_id = (select auth.uid()));

create policy "persons_insert_own"
  on public.persons
  for insert
  with check (user_id = (select auth.uid()) and archived_at is null);

-- Only active rows are updatable, so archiving is one-way: no edits and no restore once
-- archived_at is set (spec Q3).
create policy "persons_update_own_active"
  on public.persons
  for update
  using (user_id = (select auth.uid()) and archived_at is null)
  with check (user_id = (select auth.uid()));

-- No delete policy, on purpose: clients can never physically delete a person (ADR-012). The only
-- physical removal is account deletion, which cascades auth.users → profiles → persons (ADR-016).
