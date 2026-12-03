-- 004-offline-first: server version + last operation id for sync (data-model §1, backend-api B1).
-- Additive only: existing rows get version = 1, last_op_id = null. RLS policies unchanged (the
-- new columns inherit row-level owner isolation). version is server-owned: the trigger overwrites
-- any client value. last_op_id is informational for reconciliation, never used for authorization.
--
-- Rollback (before any client depends on it; not executed):
--   drop trigger if exists persons_bump_version on public.persons;
--   drop trigger if exists occasions_bump_version on public.occasions;
--   drop function if exists public.bump_version();
--   alter table public.persons drop column if exists version, drop column if exists last_op_id;
--   alter table public.occasions drop column if exists version, drop column if exists last_op_id;

alter table public.persons
  add column if not exists version bigint not null default 1,
  add column if not exists last_op_id uuid null;

alter table public.occasions
  add column if not exists version bigint not null default 1,
  add column if not exists last_op_id uuid null;

create or replace function public.bump_version()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.version := old.version + 1;
  return new;
end;
$$;

create trigger persons_bump_version
  before update on public.persons
  for each row execute function public.bump_version();

create trigger occasions_bump_version
  before update on public.occasions
  for each row execute function public.bump_version();
