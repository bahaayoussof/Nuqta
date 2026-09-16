# Phase 1 Data Model: Authentication

Extends the conceptual `profiles` entity from `specs/data-model.md` with the concrete detail this
feature needs. No migrations or SQL are written here — this is schema-level design for
`/speckit-tasks` to turn into actual migrations during implementation.

## Entity: `profiles`

Ownership root for all of a user's data (per `specs/data-model.md`). One row per authenticated
user, keyed by the Supabase Auth user id.

| Field | Type (conceptual) | Required | Notes |
|---|---|---|---|
| `id` | UUID | yes | Same value as the Supabase Auth user id (`auth.users.id`) — this table's primary key, not a separate generated id. |
| `email` | text | yes | Sourced from Google at first sign-in (Clarification Q1) or entered directly at email/password sign-up (FR-005). Not independently editable by this feature. |
| `display_name` | text | yes | Sourced from Google at first sign-in (Clarification Q1), or required as a form field at email/password sign-up since no external source supplies it (FR-020). No avatar/photo field — explicitly excluded, for either method. |
| `locale` | text (enum-like: `ar`, `en`) | yes | Default `ar` (Arabic-first, per `specs/product.md`). |
| `theme` | text (enum-like: `light`, `dark`, `system`) | yes | Default `system`. |
| `currency` | text (ISO 4217-style code) | yes | Default `EGP` (ADR-013). Single value per profile — no per-transaction currency. |
| `created_at` | timestamp | yes | Set on insert. |
| `updated_at` | timestamp | yes | Updated on any profile change (not modified by this feature beyond creation). |

### Validation rules

- `email` and `display_name` are populated at profile-creation time — from the Google identity for
  Google sign-in (always supplied by a consented Google flow), or from the validated sign-up form
  for email/password (FR-018–FR-020) — and are never empty either way.
- `locale`, `theme`, `currency` must be one of their defined allowed values; a value outside the
  known set is a data-integrity bug, not a valid user state.
- `id` must equal the requester's own authenticated user id for every read/write (RLS-enforced,
  see `contracts/rls-policies.md`) — this feature performs no cross-user profile access.

### Lifecycle

- **Created**: exactly once, on a user's first successful account creation via either Google
  sign-in or **confirmed** email/password sign-up (FR-005, FR-026) — an email/password `signUp`
  call alone does not yet create the profile; the row is created once the identity is verified
  (either at confirmation-link completion, or immediately for Google since Google-verified emails
  are already verified). Creation is idempotent on the user id — a retried bootstrap call must not
  create a second row. Corrected note: the same real-world person signing up via Google and
  separately via email/password with the **same verified email** resolves to **one** profile, not
  two — Supabase's automatic identity linking attaches the new identity to the existing
  `auth.users` row when emails match and both are verified, so the profile-bootstrap upsert runs
  against that same existing user id rather than a new one (see `research.md` "Cross-method
  identity collision — CORRECTED").
- **Read**: on every app open, to resume session/locale/theme context (not a new requirement beyond
  what session handling implies).
- **Updated**: not performed by this feature (profile field edits belong to the future `settings`
  feature, per `specs/README.md` §Planned Feature Order) — included here only for completeness of
  the table shape.
- **Deleted**: as part of account deletion (FR-013–FR-016) — the profile row (and, by extension,
  all rows owned by this user id across other tables, once they exist) is permanently removed, with
  no retention period (ADR-016). Exact cascade mechanics (foreign-key `ON DELETE CASCADE` vs.
  explicit multi-step delete) are a task-level implementation decision, not fixed here.

## No other entities

This feature does not introduce `persons`, `occasions`, or `transactions` rows — those remain
defined in `specs/data-model.md` for their own future features. Authentication only owns
`profiles`.

## Out of scope for this data model

- Any field for avatar/photo — explicitly excluded per Clarification Q1.
- Any session/device-tracking table — explicitly not built, per Clarification Q3 (multi-device
  sessions are supported without a tracking table; see `research.md`).
