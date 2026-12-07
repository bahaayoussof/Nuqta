# Governance Drafts — Transactions Sync (006)

**Status**: DRAFT for user review. Not applied. Split from 005 `governance-drafts.md` on 2026-12-03.
Spec P2 (now in 006) approves syncing transactions "in exactly 004's scope; governance text drafted
at plan time, applied as a separate step". Numbering confirmed by the user 2026-12-03: ADR-027 =
local store safety (007), **ADR-028 = this ADR**.

## §1 Constitution — no amendment needed

Principle IX already says: "extending synchronization to new entities each require approval in
their own spec". Spec 006 (P2) is that approval. No version bump. Amendment history unchanged.

## §2 `specs/decisions.md` — new ADR-028 (draft)

> ### ADR-028 — Transactions are synchronized offline-first (specs 005 + 006)
>
> **Status**: Proposed (draft — not yet reviewed). Becomes Accepted only after the user approves
> this text and the separate governance task applies it. Spec 006 P2 approves the *scope*
> (syncing transactions); it does not accept this ADR document. **Extends**: ADR-022, ADR-026, ADR-027.
>
> **Decision**: Transactions use the per-account local store, the single outbox and the foreground
> sync engine of ADR-022, unchanged in scope (one active device, foreground only, Supabase
> PostgREST under RLS). Server `transactions` carries `version` + `last_op_id` like persons and
> occasions; "delete" is a one-way archive (`archived_at`). References are owner-checked by
> composite foreign keys `(person_id|occasion_id, user_id)`, `NO ACTION`, so account deletion
> still cascades. A transaction change is sent only after the person and occasion it will
> reference (its effective references) are confirmed; waiting is not failing and costs no attempt.
>
> **Local store** (spec 005, released together with 006): the outbox is rebuilt once (1 → 2) in one
> transaction that preserves every queued change and the sequence high-water mark.
>
> **Consequences**: Full pull is paged by id and each table ends
> only on an empty page (independent of the server's `max_rows`).

## §3 `specs/architecture.md` — sync section (draft addition)

> Synced entities: persons, occasions, transactions (specs 005, 006). Cross-record rule: transaction
> changes wait for their referenced person/occasion to be confirmed (no other cross-record
> ordering).

## §4 `specs/product.md` / `specs/security.md` (draft additions)

- product.md: Transactions available offline with the same guarantees as Persons/Occasions.
- security.md: RLS + composite FKs enforce reference ownership on the server.
