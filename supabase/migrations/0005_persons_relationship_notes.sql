-- 002-persons scope revision (2026-10-21): optional relationship and notes on persons.
-- Additive only: 0003/0004 are applied and stay untouched; existing rows get null. RLS is
-- unchanged — every persons policy is row-level, so the new columns get the same owner isolation.
-- See specs/002-persons/data-model.md and research.md R17.

alter table public.persons
  add column if not exists relationship text null
    constraint persons_relationship_check
    check (relationship is null or (relationship = btrim(relationship) and char_length(relationship) between 1 and 50)),
  add column if not exists notes text null
    constraint persons_notes_check
    check (notes is null or (notes = btrim(notes) and char_length(notes) between 1 and 500));

comment on column public.persons.relationship is
  'Optional free-text relationship to the user (e.g. صديق, قريب), trimmed, 1–50 chars.';
comment on column public.persons.notes is
  'Optional free-text notes about the person, trimmed, 1–500 chars.';
