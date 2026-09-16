# Contract: Row Level Security Policy Intent — `profiles`

Prose description of the authorization rules the `profiles` table's RLS policies must enforce.
Actual SQL policy definitions are written during implementation/tasks (per `specs/security.md`,
which reserves literal RLS SQL for feature implementation, not planning docs).

## Table: `profiles`

- **Row Level Security**: enabled (mandatory — no user-owned table may ship without RLS, per
  Constitution Principle IV).
- **Select**: a request may read a `profiles` row only where the row's `id` equals the requester's
  authenticated user id — regardless of whether that identity signed in via Google or
  email/password. No user can read another user's profile.
- **Insert**: a request may insert a `profiles` row only where the inserted `id` equals the
  requester's authenticated user id. This is what makes the client-side "create-if-missing"
  bootstrap in `auth-service.md` safe for both sign-in methods — a user can never create a profile
  for anyone else.
- **Update**: not exercised by this feature (no profile-editing flow here; Account/Profile in this
  feature is view-only per FR-022/FR-023), but the policy should still restrict updates to
  `id = requester's id`, matching the same pattern, so the future `settings` feature inherits a
  correct policy rather than needing a new one.
- **Delete**: account deletion (FR-013–FR-016) happens through the trusted server-side path
  described in `auth-service.md`/`research.md` (Edge Function using the service role), not through
  a client-issued delete under RLS. A `delete` policy scoped to `id = requester's id` MAY still be
  added for defense-in-depth/consistency, but it is not what account deletion relies on.

## Cross-cutting rule

- No policy on this table (or any future table) may grant access based on anything other than the
  authenticated requester's own id — no role- or group-based sharing exists in MVP (per
  `specs/product.md` scope: no shared/family accounts).
