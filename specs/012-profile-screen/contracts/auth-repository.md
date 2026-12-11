# Contract: authRepository additions (012)

`src/services/auth/authRepository.ts` stays the only module that calls `supabase.auth.*` or writes
`profiles`. Failures surface as `AuthRepositoryError` with a category. Feature hooks map the
categories to message keys; screens never see raw provider errors.

## `getAccountDetails(profile): Promise<AccountDetails>`

- Online: `supabase.auth.getUser()`. Offline or network failure: the stored session's `user`.
  When there is no user at all: `{ email: profile.email, pendingEmail: null, user: null }`.
- Returns the provider `user` (identities, app_metadata); the hook derives `signInMethods` with the
  pure `signInMethodsOf` (`src/features/account/signInMethods.ts`), so the repository does not import
  from `features/` (Principle VIII layering).
- Side effect: if `user.email` (the confirmed address) differs from `profiles.email`, it updates
  `profiles.email` with `user.email` only — never `user.new_email` (owner 2026-12-10) — and
  returns `{ ...details, profile }` so the caller can refresh the session cache and the local
  store. A failed sync is logged and ignored (it is retried on the next load).
- Never throws for offline. Throws `invalid_session` only when the provider rejects the session.

## `updateDisplayName(name: string): Promise<Profile>`

- `profiles.update({ display_name: name.trim(), updated_at: now }).eq('id', uid).select().single()`.
- Errors: `network` · `server_error` · `invalid_session`.

## `requestEmailChange(newEmail: string): Promise<{ pendingEmail: string }>`

- `supabase.auth.updateUser({ email }, { emailRedirectTo: OAUTH_REDIRECT_URL })`.
- Errors:

  | Category | Cause |
  |---|---|
  | `email_in_use` | `email_exists` |
  | `email_invalid` | `email_address_invalid`, `validation_failed` |
  | `rate_limited` | `over_email_send_rate_limit` |
  | `network`, `server_error`, `invalid_session` | as usual |

- Precondition, checked by the hook: the account has no Google identity (FR-014).

## `changePassword(input: { currentPassword: string; newPassword: string }): Promise<void>`

- `supabase.auth.updateUser({ password: newPassword, current_password: currentPassword })`.
- Keeps the session (no sign-out).
- Errors:

  | Category | Cause |
  |---|---|
  | `wrong_current_password` | exact provider code captured on DEV, research R8 |
  | `same_password` | `same_password` |
  | `weak_password` | `weak_password` |
  | `network`, `server_error`, `invalid_session` | as usual |

- Precondition, checked by the hook: the account has an `email` identity (FR-019, FR-021).

## New error categories

`email_in_use`, `email_invalid`, `rate_limited`, `wrong_current_password`, `same_password`.
They are added to the existing union. `completePasswordReset` keeps mapping `same_password` to
`weak_password`; its behaviour is unchanged.
