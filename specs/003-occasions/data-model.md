# Data Model: Occasions (003)

Physical design for `specs/data-model.md` §occasions. Decisions: `research.md` R1–R4, R10.
Authorization: `contracts/rls-policies.md`.

## Table `public.occasions` (migration `0006_create_occasions.sql`)

| Column | Type | Null | Default | Rule |
|---|---|---|---|---|
| `id` | `uuid` | no | `gen_random_uuid()` | primary key |
| `user_id` | `uuid` | no | `auth.uid()` | FK `public.profiles(id) on delete cascade`; never sent by the client |
| `title` | `text` | no | — | `title = btrim(title) and char_length(title) between 1 and 100` |
| `type` | `text` | no | — | `type in ('wedding','engagement','marriage_contract','newborn','birthday','other')` |
| `occasion_date` | `date` | yes | — | calendar day, no time; null = no date |
| `notes` | `text` | yes | — | `notes is null or (notes = btrim(notes) and char_length(notes) between 1 and 500)` |
| `archived_at` | `timestamptz` | yes | — | null = active; set once by archive; never cleared (RLS) |
| `created_at` | `timestamptz` | no | `now()` | |
| `updated_at` | `timestamptz` | no | `now()` | `occasions_set_updated_at` trigger, `extensions.moddatetime(updated_at)` |

Index: `occasions_user_id_idx` on `(user_id)` (FK + every RLS predicate).
Table comment: archive-only deletion (spec Q1), titles not unique (FR-003), no "closed" state
(ADR-015).

Not stored (derived or out of scope): linked-transaction count (derived from transactions, R8),
money totals, persons/guests, reminders. No link to `persons`.

### Future reference (Transactions, 004 — not built here)

`transactions.occasion_id uuid null references public.occasions(id)` — no cascade needed, because
occasions are never physically deleted except through account deletion, which cascades from
`profiles` to both tables. The ownership match (`occasion.user_id = transaction.user_id`) is a
Transactions-feature concern.

## State

```text
           create (archived_at null)
   ──────────────────────────────▶  ACTIVE  ── edit (title/type/date/notes) ──▶ ACTIVE
                                      │
                                      │ archive (archived_at = now)
                                      ▼
                                   ARCHIVED  — read-only; no edit, no restore (RLS)
```

## App types (`src/types/occasions.ts`)

```ts
export const OCCASION_TYPES = ['wedding', 'engagement', 'marriage_contract', 'newborn', 'birthday', 'other'] as const;
export type OccasionType = (typeof OCCASION_TYPES)[number];

export interface Occasion {
  id: string;
  title: string;
  type: OccasionType;
  date: string | null;        // 'YYYY-MM-DD' (R4)
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OccasionInput {  // what create/update send — never user_id / archived_at
  title: string;
  type: OccasionType;
  date: string | null;
  notes: string | null;
}
```

Row mapping `occasion_date` ↔ `date`, `archived_at` ↔ `archivedAt` etc. lives only in the repository.

## Validation (form → `OccasionInput`, `src/features/occasions/schemas.ts`)

| Field | Form value | Rule | Error key (`occasions` ns) |
|---|---|---|---|
| title | string | trim; 1–100 chars | `form.titleRequired`, `form.titleTooLong` |
| type | `''` or key | must be one of `OCCASION_TYPES`; `''` (unselected) rejected | `form.typeRequired` |
| date | `''` or `YYYY-MM-DD` | valid calendar date or `''` → `null` | — (only produced by the picker) |
| notes | string | trim (inner line breaks kept); empty → `null`; ≤ 500 | `form.notesTooLong` |

Defaults (add): `{ title: '', type: '', date: '', notes: '' }` — type unselected, date empty
(FR-005a, spec Assumptions). Edit: current values (`date ?? ''`, `notes ?? ''`).

## List order and derived values

- Active list: `archived_at is null`, ordered `occasion_date desc nulls last, created_at desc`
  (FR-010).
- Total in the section header = number of active occasions loaded (not search-narrowed).
- Linked-transaction count = `occasionTransactionCount(id)` → `0` until Transactions (R8).

## Ownership and lifecycle

- Owner = `auth.uid()` via column default; enforced by RLS (`contracts/rls-policies.md`).
- Archive is the only "delete"; archived rows stay readable by their owner (future transaction
  references, FR-022).
- Account deletion: `auth.users` → `profiles` → `occasions` cascade (existing `delete-account` Edge
  Function, unchanged, ADR-016).
