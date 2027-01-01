# Data Model (Conceptual)

> **Partly out of date.** Constitution 2.0.0 removed Supabase, sign-in and server sync (ADR-029).
> Out of date below: `user_id` ownership, Supabase Auth profiles, account deletion, and archiving a
> person (ADR-033). The current schema is in `src/services/db/schema.ts`.

This is a **conceptual** data model. No SQL, no migrations, no schema DDL — that belongs to a later
implementation phase (per feature, under `specs/<feature>/` plans/tasks).

Identifiers are conceptually UUIDs. All user-owned records are scoped to the authenticated user's
identity (Constitution Principle IV, Security by Default) — every document below that is
user-owned carries a `user_id`-equivalent ownership reference.

## Money representation

MVP uses **one preferred currency per user/profile** (default: **EGP** for the initial target
audience — see ADR-013). Transactions do not carry an independent currency in MVP; the profile's
currency applies to all of a user's transactions. Multi-currency support is explicitly out of
scope for MVP.

Prefer **integer minor units** (e.g. cents/fils/qirsh-equivalent — smallest currency unit as an
integer) conceptually, rather than a floating-point decimal amount.

Why floating point is unsafe: binary floating-point (e.g. IEEE 754 `double`) cannot represent most
decimal fractions exactly (e.g. `0.1 + 0.2 !== 0.3`), which silently corrupts running totals and
balances over many operations. A ledger app must not risk that class of bug — hence Constitution
Principle III mandates precision-safe representation.

## Conceptual entities

### profiles

- **Purpose**: the app-level record for an authenticated User (extends Supabase Auth identity with
  app-specific fields).
- **Conceptual fields**: id, display name, locale/language preference, theme preference,
  preferred currency (default EGP — ADR-013), created_at, updated_at.
- **Ownership**: one profile per authenticated user; the profile IS the ownership root for
  everything else.
- **Relationships**: has many Persons, Occasions, Transactions.
- **Lifecycle**: created on first sign-in. Account deletion permanently deletes the user's owned
  application data after explicit confirmation, with no application-level retention period (see
  ADR-016 and `specs/security.md`). Exact Supabase/Auth deletion mechanics belong to the later
  account/auth plan.

### persons

- **Purpose**: someone the user exchanges money with.
- **Conceptual fields**: id, user_id (owner), name, optional contact info, an archived/active
  status marker, created_at, updated_at.
- **Ownership**: scoped to the owning user.
- **Relationships**: has many Transactions. May relate to Occasions indirectly through
  Transactions.
- **Lifecycle**: archive/soft-delete only — a Person referenced by transaction history is never
  cascade-deleted, so existing financial history stays intact (ADR-012). Archived Persons should
  not normally appear in active selection flows (e.g. the "pick a person" list when recording a
  new transaction), but their past transactions remain visible/intact. Exact physical schema
  (e.g. an `archived_at` timestamp vs. a boolean flag) is left for implementation planning.
- **Name uniqueness**: not enforced — multiple Persons may share the same `name` (ADR-017).
  Duplicate detection/merge is out of scope for MVP.

### occasions

- **Purpose**: a social event context (wedding, birthday, etc.) that groups related transactions.
- **Conceptual fields**: id, user_id (owner), title, date, notes, created_at,
  updated_at.
- **Ownership**: scoped to the owning user.
- **Relationships**: may have many Transactions. The link is optional on the Transaction side — a
  Transaction is not required to reference an Occasion (ADR-011).
- **Lifecycle**: Occasions have no "closed" state in MVP — this does not restrict editing of
  linked transactions (ADR-015).

### transactions

- **Purpose**: a single record of money moving between the user and a Person, in one direction.
- **Conceptual fields**:
  - `id`
  - `user_id` — owner
  - `person_id` — the counterparty Person
  - `occasion_id` — nullable; a transaction may exist without an Occasion (ADR-011)
  - `direction` — `RECEIVED` | `PAID`
  - `amount_minor` — integer, positive, smallest currency unit
  - `transaction_date`
  - `notes` — optional free text
  - `created_at`
  - `updated_at`
- **Ownership**: scoped to the owning user; `person_id` (and `occasion_id` if present) must
  reference records owned by the same user.
- **Relationships**: belongs to one User, one Person, optionally one Occasion.
- **Lifecycle**: this is the source-of-truth ledger entry — balances derive from these records
  (see `specs/domain-model.md`). Transactions may be edited at any time — no editing time window
  in MVP (ADR-015). No audit trail beyond `created_at`/`updated_at` is kept (ADR-014).

## Accepted decisions affecting nullability/requiredness

- `occasion_id` — nullable/optional (ADR-011).
- `notes` — optional free text (unchanged, not in question).
- Person `archived` status — Persons are archived, not deleted, so referencing transactions are
  never orphaned (ADR-012).
- Single `currency` lives on the profile, not per-transaction (ADR-013).

## Open Questions

None remaining from the original foundation pass. Any newly discovered ambiguity is resolved
per-feature via `/speckit-clarify` when the `transactions`, `occasions`, or `persons` features are
specified — not guessed here.
