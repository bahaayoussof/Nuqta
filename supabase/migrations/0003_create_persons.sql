-- 002-persons: persons table.
-- Someone the user exchanges money with (not an app user). See specs/002-persons/data-model.md
-- for field rationale. Balance is never stored — it is derived from transactions (Constitution III).

create extension if not exists moddatetime schema extensions;

create table if not exists public.persons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (name = btrim(name) and char_length(name) between 1 and 100),
  phone text null check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists persons_user_id_idx on public.persons (user_id);

create trigger persons_set_updated_at
  before update on public.persons
  for each row execute procedure extensions.moddatetime (updated_at);

comment on table public.persons is
  'People a user exchanges money with. Delete = archive via archived_at, never a row delete (ADR-012); names are not unique (ADR-017).';
