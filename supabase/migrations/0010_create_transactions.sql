-- 006-transactions-sync: transactions table (specs/006-transactions-sync/data-model.md §1,
-- contracts/backend-api.md). Additive only. Amounts are integer piastres (FR-002); balances are
-- never stored, always derived (Constitution III). Delete = archive via archived_at (P1, one-way).
-- version is server-owned (bump_version trigger overwrites any client value); last_op_id is
-- written by every create/edit/delete for reconciliation, never used for authorization.
--
-- References use composite FKs (person_id, user_id) / (occasion_id, user_id), so a transaction can
-- only point at the same user's person/occasion. NO ACTION (not RESTRICT): account deletion
-- cascades auth.users → profiles → persons/occasions/transactions in one statement and NO ACTION is
-- checked after the cascade (research R7).
--
-- Rollback (safe only before any client version that syncs transactions is released; not
-- executed):
--   drop table if exists public.transactions;
--   alter table public.persons drop constraint if exists persons_id_user_id_key;
--   alter table public.occasions drop constraint if exists occasions_id_user_id_key;

alter table public.persons
  add constraint persons_id_user_id_key unique (id, user_id);

alter table public.occasions
  add constraint occasions_id_user_id_key unique (id, user_id);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  person_id uuid not null,
  occasion_id uuid null,
  direction text not null check (direction in ('RECEIVED', 'PAID')),
  amount_minor bigint not null check (amount_minor between 1 and 1000000000),
  transaction_date date not null,
  note text null check (
    note is null or (note = btrim(note) and char_length(note) between 1 and 500)
  ),
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  last_op_id uuid null,
  constraint transactions_person_fkey foreign key (person_id, user_id)
    references public.persons (id, user_id) on delete no action,
  constraint transactions_occasion_fkey foreign key (occasion_id, user_id)
    references public.occasions (id, user_id) on delete no action
);

create index if not exists transactions_user_id_idx on public.transactions (user_id);
create index if not exists transactions_person_idx on public.transactions (person_id, user_id);
create index if not exists transactions_occasion_idx on public.transactions (occasion_id, user_id);

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute procedure extensions.moddatetime (updated_at);

create trigger transactions_bump_version
  before update on public.transactions
  for each row execute function public.bump_version();

comment on table public.transactions is
  'Money received from / paid to a person, optionally at an occasion. Amounts in piastres. Delete = archive via archived_at, never a row delete (P1); balances are derived, never stored.';
