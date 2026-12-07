# Data Model: Persons (002)

Physical model for `spec.md`, refining `specs/data-model.md` §persons. SQL is written during
implementation (`supabase/migrations/0003_create_persons.sql`, `0004_persons_rls.sql`, both
applied to DEV 2026-10-21 and never edited again; `0005_persons_relationship_notes.sql` adds the
two optional columns of the 2026-10-21 scope revision — additive, existing rows get `null`); this
file fixes the shape and rules. Policies: `contracts/rls-policies.md` (row-level, unchanged by
0005).

## Table `public.persons`

| Column | Type | Null | Default | Rule |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | primary key |
| `user_id` | uuid | no | `auth.uid()` | FK → `public.profiles(id)` `on delete cascade` (account deletion only, ADR-016) |
| `name` | text | no | — | `name = btrim(name)` and `char_length(name)` 1–100 (research R4); not unique (ADR-017) |
| `phone` | text | yes | `null` | `null` or `^\+?[0-9]{7,15}$` (research R5); not unique |
| `relationship` | text | yes | `null` | `null` or `relationship = btrim(relationship)` and `char_length` 1–50 (research R17); migration 0005 |
| `notes` | text | yes | `null` | `null` or `notes = btrim(notes)` and `char_length` 1–500 (research R17); migration 0005 |
| `archived_at` | timestamptz | yes | `null` | `null` = active; set once, never cleared (RLS, research R2) |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | maintained by `moddatetime` trigger (research R3) |

**Index**: `persons_user_id_idx` on `(user_id)` — every query filters by owner; also covers the FK.

**Not stored**: balance (derived, Constitution III), any contact field besides `phone` (FR-006),
last activity / last occasion (derived later from transactions), avatar.

## State transitions

```
            create                archive (delete action)
  (none) ───────────▶ ACTIVE ───────────────────────────▶ ARCHIVED
                       │  ▲                                  │
                       └──┘ edit fields                      └─ terminal in MVP:
                                                                no edit, no restore (Q3)
```

- `ACTIVE`: `archived_at is null`. Listed, searchable, editable, archivable.
- `ARCHIVED`: `archived_at` set. Not listed, not searchable, not selectable for new transactions,
  not editable; still readable by its owner so references resolve (FR-021).
- Physical deletion: only through account deletion cascade (ADR-016).

## Domain types (`src/types/persons.ts`)

```ts
interface Person {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PersonInput {          // form + create/update payload, after schema parsing
  name: string;                  // trimmed, 1–100
  phone: string | null;          // normalized or null
  relationship: string | null;   // trimmed, 1–50, or null
  notes: string | null;          // trimmed, 1–500, inner line breaks kept, or null
}
```

`user_id` is not exposed to the app: the database fills it and RLS checks it.

## Validation (`src/features/persons/schemas.ts`, Zod)

| Field | Input handling | Error key |
|---|---|---|
| `name` | trim → required → max 100 | `persons:form.nameRequired`, `persons:form.nameTooLong` |
| `phone` | trim → empty ⇒ `null` → digits to ASCII → strip spaces `-` `(` `)` → `^\+?[0-9]{7,15}$` | `persons:form.phoneInvalid` |
| `relationship` | trim → empty ⇒ `null` → max 50 | `persons:form.relationshipTooLong` |
| `notes` | trim → empty ⇒ `null` → max 500 | `persons:form.notesTooLong` |

The DB checks mirror these rules; the client never relies on them for messages.

## Derived balance (`src/lib/balance.ts`)

```ts
type Direction = 'RECEIVED' | 'PAID';
interface BalanceInput { direction: Direction; amountMinor: number }  // positive integer
type BalanceStatus = 'positive' | 'negative' | 'settled';

deriveBalance(items: BalanceInput[]): { balanceMinor: number; status: BalanceStatus }
// balanceMinor = Σ RECEIVED − Σ PAID   (integers only)
// status: > 0 positive, < 0 negative, = 0 settled
```

Source of `items` in this feature: `personTransactions(personId)` → `[]` (research R7), so every
person shows `0` / `settled`. The Transactions feature replaces only that source.

| Status | Color family (DESIGN.md §5) | PersonRow badge (§16) | Balance Summary (§17) |
|---|---|---|---|
| `positive` | received / green | `عنده` | `ليك فلوس` |
| `negative` | paid / red | `عليك` | `عليك فلوس` |
| `settled` | neutral / gray | `خالص` | `خالص` |

> **Superseded 2026-12-03 by `specs/005-transactions/spec.md` (Q1, R1, R3, FR-030)** — the table
> above is the historical 002 mapping. Current authority: `positive` (user owes the person) →
> paid / red, `عليك` / `عليك فلوس`, "You owe"; `negative` (person owes the user) → received /
> green, `عنده` / `ليك فلوس`, "Owes you" / "You're owed"; `settled` unchanged. Formula unchanged.

**List filter** (`src/features/persons/search.ts`): `BalanceFilter = 'all' | BalanceStatus`.
`filterPersons(items, query, filter)` keeps items whose name or relationship matches the query
(R11) **and** whose derived `status` equals the filter (`all` keeps every status).
`countByStatus(items)` → `{ all, positive, negative, settled }` over all active items, for the
chip labels. Both are pure and read only derived data.

Positive/negative Arabic wording: kept as DESIGN.md writes it; deferred product decision D1
(plan.md), to resolve before the Transactions feature.

## Relationships

- `profiles 1 ─── * persons` (owner).
- `persons 1 ─── * transactions` — added by the Transactions feature. That feature's FK from
  `transactions.person_id` must not cascade on person deletion (ADR-012); persons are never
  deleted by clients anyway (no delete policy).
