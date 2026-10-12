-- Phase 3 (Foundational): profiles table.
-- One row per authenticated user, keyed by the Supabase Auth user id. See
-- specs/001-authentication/data-model.md for field rationale and defaults.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null,
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  currency text not null default 'EGP',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Ownership root for all of a user''s data. One row per auth.users id (data-model.md).';
