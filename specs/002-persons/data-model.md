# Data Model: Persons (002)

Physical model for `spec.md`, refining `specs/data-model.md` §persons. SQL is written during
implementation (`supabase/migrations/0003_create_persons.sql`, `0004_persons_rls.sql`); this file
fixes the shape and rules. Policies: `contracts/rls-policies.md`.

## Table `public.persons`

| Column | Type | Null | Default | Rule |
|---|---|---|---|---|
| `id` | uuid | no | `gen_random_uuid()` | primary key |
| `user_id` | uuid | no | `auth.uid()` | FK → `public.profiles(id)` `on delete cascade` (account deletion only, ADR-016) |
| `name` | text | no | — | `name = btrim(name)` and `char_length(name)` 1–100 (research R4); not unique (ADR-017) |
| `phone` | text | yes | `null` | `null` or `^\+?[0-9]{7,15}$` (research R5); not unique |
| `archived_at` | timestamptz | yes | `null` | `null` = active; set once, never cleared (RLS, research R2) |
| `created_at` | timestamptz | no | `now()` | |
| `updated_at` | timestamptz | no | `now()` | maintained by `moddatetime` trigger (research R3) |

**Index**: `persons_user_id_idx` on `(user_id)` — every query filters by owner; also covers the FK.

**Not stored**: balance (derived, Constitution III), any contact field besides `phone` (FR-006),
notes, avatar.

## State transitions

```
            create                archive (delete action)
  (none) ───────────▶ ACTIVE ───────────────────────────▶ ARCHIVED
                       │  ▲                                  │
                       └──┘ edit name/phone                  └─ terminal in MVP:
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
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface PersonInput {      // form + create/update payload, after schema parsing
  name: string;              // trimmed, 1–100
  phone: string | null;      // normalized or null
}
```

`user_id` is not exposed to the app: the database fills it and RLS checks it.

## Validation (`src/features/persons/schemas.ts`, Zod)

| Field | Input handling | Error key |
|---|---|---|
| `name` | trim → required → max 100 | `persons:form.nameRequired`, `persons:form.nameTooLong` |
| `phone` | trim → empty ⇒ `null` → digits to ASCII → strip spaces `-` `(` `)` → `^\+?[0-9]{7,15}$` | `persons:form.phoneInvalid` |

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

Positive/negative Arabic wording: kept as DESIGN.md writes it; deferred product decision D1
(plan.md), to resolve before the Transactions feature.

## Relationships

- `profiles 1 ─── * persons` (owner).
- `persons 1 ─── * transactions` — added by the Transactions feature. That feature's FK from
  `transactions.person_id` must not cascade on person deletion (ADR-012); persons are never
  deleted by clients anyway (no delete policy).
