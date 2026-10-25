-- 003-occasions: occasions table.
-- A social event the user records money around (wedding, engagement, …). See
-- specs/003-occasions/data-model.md for field rationale. The linked-transaction count is never
-- stored — it is derived from transactions (Constitution III).

create table if not exists public.occasions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (title = btrim(title) and char_length(title) between 1 and 100),
  type text not null check (
    type in ('wedding', 'engagement', 'marriage_contract', 'newborn', 'birthday', 'other')
  ),
  occasion_date date null,
  notes text null check (
    notes is null or (notes = btrim(notes) and char_length(notes) between 1 and 500)
  ),
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists occasions_user_id_idx on public.occasions (user_id);

create trigger occasions_set_updated_at
  before update on public.occasions
  for each row execute procedure extensions.moddatetime (updated_at);

comment on table public.occasions is
  'Social occasions a user records money around. Delete = archive via archived_at, never a row delete (spec Q1); titles are not unique (FR-003); there is no closed state (ADR-015).';
