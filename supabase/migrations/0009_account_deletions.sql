-- ADR-025 / backend-api §B5: durable evidence of an account deletion started on a device. Written
-- and read only by the `delete-account` Edge Function (service role); clients never touch it.
-- `user_id` is set to NULL by the FK in the same transaction that deletes the auth user, so
-- "account gone" cannot be lost between two writes. No personal data is stored.
--
-- Rollback (before any client depends on it): drop table public.account_deletions;

create table public.account_deletions (
  request_id    uuid primary key,
  user_id       uuid null references auth.users (id) on delete set null,
  verifier_hash text not null,
  requested_at  timestamptz not null default now(),
  completed_at  timestamptz null
);

alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;
