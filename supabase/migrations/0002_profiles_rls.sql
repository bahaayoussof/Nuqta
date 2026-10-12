-- Phase 3 (Foundational): Row Level Security for profiles.
-- See specs/001-authentication/contracts/rls-policies.md — every policy is scoped to
-- id = auth.uid(), with no role/group-based sharing.

alter table public.profiles enable row level security;

create policy "profiles_select_own"
  on public.profiles
  for select
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles
  for insert
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles
  for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- Defense-in-depth only — account deletion (US7) runs through the trusted Edge Function path,
-- not a client-issued delete under RLS (rls-policies.md §Delete).
create policy "profiles_delete_own"
  on public.profiles
  for delete
  using (id = auth.uid());
