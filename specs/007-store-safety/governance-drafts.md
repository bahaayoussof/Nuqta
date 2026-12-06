# Governance Drafts — Local Store Safety (007)

**Status**: APPLIED 2026-12-03 (T001-007; ADR-027 text approved by the user → Accepted). Split from 005 `governance-drafts.md` on 2026-12-03:
the store-safety paragraph of the former ADR-027 draft becomes its own ADR. Numbering
confirmed by the user 2026-12-03: **ADR-027 = local store safety (007, applied first)**, **ADR-028 =
transactions synchronized offline-first (006)**.

## §1 Constitution — no amendment needed

## §2 `specs/decisions.md` — new ADR-027 (draft)

> ### ADR-027 — Local store safety: schema detection before open, file-level removal (spec 007)
>
> **Status**: Proposed (draft — not yet reviewed). Becomes Accepted only after the user approves
> this text and the separate governance task applies it. **Extends**: ADR-022, ADR-023, ADR-026.
>
> **Decision**: the schema version is read from the database files before
> any store is opened (WAL-aware, no write; WAL frames read by SQLite's documented recovery rules,
> stopping at the first invalid frame); any state that cannot be classified safely (any rollback
> journal, an unverifiable WAL header, or a case where the parser and real SQLite disagree) is
> unreadable, never "absent"; a store newer
> than the app is never written, migrated,
> rebuilt or deleted automatically (update-required state); every removal of local data deletes
> the database file and its `-wal`/`-shm`/`-journal` at file level under the existing removal
> marker, without opening the database.
>
> **Consequences**: older (004) builds have no guard; downgrade over an upgraded store is
> unsupported (accepted limitation, spec FR-025j).

## §3 `specs/architecture.md` — local store section (draft addition)

> Local schema version is detected from files before open; removal is file-level.

## §4 `specs/security.md` (draft addition)

- security.md §Local data: newer-schema stores are never modified; removal deletes all four SQLite
  files.
