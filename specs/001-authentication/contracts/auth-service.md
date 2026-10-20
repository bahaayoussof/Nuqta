# Contract: Auth Service (repository layer)

This is the interface contract for `services/auth/authRepository` — the only module in the app
permitted to call `supabase.auth.*` or touch the `profiles` table directly (per
`specs/architecture.md` layering: UI → feature hooks → repository → Supabase). Feature hooks
(`useAuth`, `usePasswordReset`, `useDeleteAccount`) and UI never call Supabase directly.

This describes behavior/shape, not literal TypeScript signatures — exact typing is a task-level
concern.

## `signInWithGoogle()`

- **Input**: none (triggers the OAuth redirect flow).
- **Behavior**: starts Supabase Auth's Google OAuth flow. If a verified email/password account
  already exists with the same email, Supabase's automatic identity linking attaches this Google
  identity to that existing user (per FR-024) rather than creating a new one. Either way, this
  method ensures a `profiles` row exists for the resulting user id (create-if-missing with
  defaults per `data-model.md`, using Google's email/display name only if the row doesn't already
  exist), then returns the active session/user.
- **Flow** (clarified 2026-10-13, ADR-019/ADR-021): PKCE with the S256 challenge method and the
  redirect URL `nuqta://callback`. The consent page opens in the in-app browser session; this
  method reads the code from the returned redirect and exchanges it once. If the authorization URL
  does not declare `code_challenge_method=s256`, the browser is not opened and the method fails
  with `server_error` — there is no fallback to `plain`.
- **Display name** (clarified 2026-10-13): when a new row is created, the display name is the one
  Google provides; if Google provides none, the Google email is used instead. An existing
  `profiles` row is never modified by this method — in particular its display name is never
  overwritten.
- **Output (success)**: `{ session, profile }`.
- **Output (failure)**: a typed error — `cancelled` (the user closed the browser session or
  denied consent), `network`, `provider_error` (Google or the OAuth exchange reported a failure),
  `server_error` (FR-001, edge cases in `spec.md`). No session and no profile row is left behind
  by a failed or cancelled attempt.
- **Idempotency**: safe to call again after a cancelled/failed attempt with no side effects beyond
  a retry.

## `signUpWithPassword({ email, password, displayName })`

- **Input**: validated email, password, display name (validation performed by the caller's Zod
  schema per `plan.md` §Forms — this method assumes already-validated input, it does not
  re-validate format).
- **Behavior**: creates a Supabase Auth email/password identity in an **unconfirmed** state
  (FR-026) and triggers Supabase's confirmation email. It does **not** create the `profiles` row
  yet and does **not** return an active session — the account is not usable until confirmed.
  Per FR-029, this method returns the same "pending confirmation" outcome whether the email is
  genuinely new or already belongs to a verified account elsewhere (Google or another
  email/password signup) — it MUST NOT return a distinguishable `email_in_use` error, since doing
  so would leak account existence. (Superseds the earlier version of this contract, which
  incorrectly specified an immediate session and an `email_in_use` error — see `research.md`
  "Cross-method identity collision — CORRECTED".)
- **Output (success)**: `{ status: 'pending_confirmation' }` — no session, no profile yet.
- **Output (failure)**: typed error — `weak_password` (surfaced from the provider's rejection),
  `network`, `server_error`. No `email_in_use` variant (see above).

## `resendConfirmationEmail({ email })`

- **Input**: email (the one just used for sign-up).
- **Behavior**: re-triggers Supabase's confirmation email for a still-pending sign-up (FR-027),
  subject to the provider's own rate limiting.
- **Output**: success (generic) or `network`/`server_error`/`rate_limited`.

## `exchangeEmailLinkCode({ code })` (invoked from the deep-link callback route)

Added 2026-10-19 (user-approved, resolves the T041 PKCE questions).

- **Input**: the `code` query parameter of a `nuqta://callback` email link (signup confirmation or
  password recovery).
- **Behavior**: exchanges the code exactly once for a session (PKCE, ADR-021) and reports which
  kind of link it was, from the exchange result. The callback route never calls it for a code that
  belongs to a Google sign-in still in progress (`signInWithGoogle()` owns that exchange), nor when
  a session already exists.
- **Output (success)**: `{ type: 'signup' | 'recovery' }`. The caller then calls
  `completeSignUpConfirmation()` (signup) or routes to the reset-password screen (recovery).
- **Output (failure)**: `link_expired_or_used` — also for a link opened on a device that did not
  start the flow (no stored PKCE verifier): the user sees the same error and "request new
  email" action as for an expired link. Plus `network`/`server_error`.

## `completeSignUpConfirmation()` (invoked from the deep-link callback route)

- **Input**: none — called after the app resumes from the signup-confirmation deep link, using the
  session Supabase establishes at that point.
- **Behavior**: on confirmation, Supabase either creates a new `auth.users` identity or — per its
  automatic identity linking — attaches this identity to an existing verified-email user (e.g. one
  created via Google). Either way, this method then ensures a `profiles` row exists for the
  resulting user id (create-if-missing with defaults, using the sign-up form's email/display name
  — or leaving an existing Google-sourced profile untouched if one already existed for that linked
  user id), then returns the active session/profile (FR-005, FR-024).
- **Output (success)**: `{ session, profile }`.
- **Output (failure)**: `link_expired_or_used`, `network`, `server_error`.

## `signInWithPassword({ email, password })`

- **Input**: email, password.
- **Behavior**: authenticates against an existing email/password account (FR-003).
- **Output (success)**: `{ session, profile }`.
- **Output (failure)**: a single generic `invalid_credentials` error for both "no such account" and
  "wrong password" (does not distinguish the two, to avoid revealing account existence), plus
  `network`/`server_error`.

## `requestPasswordReset({ email })`

- **Input**: email.
- **Behavior**: triggers Supabase's `resetPasswordForEmail` with the app's deep-link redirect
  (FR-004). Always resolves to the same success outcome regardless of whether the email matches an
  account (FR-025) — the caller must not be able to distinguish "sent" from "no such account" from
  this method's return value.
- **Output**: success (generic) or `network`/`server_error` only — never an "account not found"
  variant.

## `completePasswordReset({ newPassword })`

- **Input**: new password (already validated + confirmed by the caller's form).
- **Behavior**: called after the app resumes from the password-reset deep link, using the
  recovery session Supabase attaches to that link, to set the new password (FR-004).
- **Output (success)**: password updated; caller then routes the user to sign in with it.
- **Output (failure)**: `link_expired_or_used`, `weak_password`, `network`, `server_error`.

## `getSession()`

- **Input**: none.
- **Behavior**: returns the current locally-persisted session, if any, and validates it against
  Supabase (surfacing an "invalid/expired" result if the backend rejects it) — this is the
  app-open validity check from FR-008. Method-agnostic — works the same whether the session came
  from Google or email/password.
- **Output (success)**: `{ session, profile } | null`. `null` means signed out, or a session the
  backend has **confirmed** invalid — never "the check could not be completed".
- **Output (failure)**: a typed `network` or `server_error` error (per the shared error contract
  below) when the check cannot be completed — backend unreachable, or backend failing. The
  locally-persisted session MUST be left untouched in that case (FR-007), so the caller can retry.
- **What counts as confirmed invalid** (clarified 2026-10-13): only the auth server rejecting the
  session itself — no session to load, or its refresh refused. An HTTP 401 on the profile request
  is **not** sufficient on its own: the access token may only need refreshing. On such a 401 the
  method refreshes the session once and repeats the request; it returns `null` (and clears the
  local session) only if the auth server refuses that refresh. If the refresh cannot be completed
  it fails with `network`/`server_error`; if a freshly refreshed token is still answered 401, the
  session is not what is wrong and it fails with `server_error`.
- `invalid_session` is therefore never surfaced by this method — that outcome is the `null` result.

## `signOut()`

- **Input**: none.
- **Behavior**: ends the local session only (per FR-009 — other devices' sessions are
  untouched). All subsequently cached user data must be cleared from client state (TanStack Query
  cache invalidation is a hook-level concern, not this repository's).
- **Output**: success/failure (failure should be rare — e.g. no network — and the caller decides
  whether to force local sign-out anyway to satisfy FR-010/FR-011).

## `deleteAccount()`

- **Input**: none (the in-app confirmation UI gates the call — no re-auth parameter of any kind,
  per Clarification Q4 / FR-014, regardless of sign-in method).
- **Behavior**: invokes the trusted deletion path (a Supabase Edge Function per `research.md`,
  not a direct client call using a privileged key) which permanently removes the user's
  `auth.users` record and all owned application data, then the repository clears the local
  session.
- **Output (success)**: confirmation the account no longer exists; caller transitions the app to
  signed-out state (FR-016).
- **Output (failure)**: a typed error; on failure, the account and data MUST remain fully intact
  (no partial deletion — edge case in `spec.md`). The repository does not attempt partial local
  cleanup on a failed deletion call.

## Error handling contract (shared across all methods above)

- Errors are surfaced as a small closed set of categories (e.g. `network`, `cancelled`,
  `invalid_credentials`, `weak_password`, `link_expired_or_used`, `rate_limited`,
  `invalid_session`, `provider_error`, `server_error`) rather than raw provider exceptions, so feature hooks and UI
  can map them to localized (i18next) user-facing copy without depending on Supabase's internal
  error shapes. Note there is intentionally no `email_in_use` category (removed in this
  correction) — see `signUpWithPassword` above.
