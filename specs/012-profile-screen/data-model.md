# Data Model: Profile and Account Screen (012)

No database migration, no new table, no storage. Everything below is either the existing `profiles`
row or a value the auth provider already holds.

## Profile (existing, unchanged shape)

`public.profiles` / `Profile` in `src/types/auth.ts`. 012 writes two columns, both under the
existing RLS policy `profiles_update_own` (`id = auth.uid()`).

| Field | Written by 012 | Rule |
|---|---|---|
| `display_name` | Name edit (FR-011) | trimmed; 1–100 characters (sign-up rule, `DISPLAY_NAME_MAX_LENGTH`) |
| `email` | Synced from the provider (FR-018) | set to `auth.users.email` when they differ, on Account screen load |
| `updated_at` | both writes | `now()` |

Local copy: the per-account store's cached profile (`meta.profile_json`) is overwritten with the
returned row after each write, so the new name survives an offline restart.

## AccountDetails (read model, not stored)

Returned by `getAccountDetails()` from the provider's user object (R6).

| Field | Source | Notes |
|---|---|---|
| `email` | `user.email` | confirmed sign-in address |
| `pendingEmail` | `user.new_email` | `null` when no change is pending |
| `signInMethods` | `user.identities[].provider`, fallback `app_metadata.providers` | subset of `['google', 'email']`, de-duplicated, order `google`, `email`; `[]` when unknown (offline, no session user) |

## EditCapabilities (derived, pure function `editCapabilities(signInMethods)`)

| signInMethods | Name | Email | Password row | Sign-in method value |
|---|---|---|---|---|
| `['email']` | pencil | pencil | تغيير chip | «إيميل وكلمة سر» / "Email and password" |
| `['google']` | pencil | locked + Google reason | locked + "no password" reason | «حساب Google» / "Google account" |
| `['google', 'email']` | pencil | locked + Google reason | تغيير chip | both values, joined by the locale's list separator |
| `[]` (unknown) | pencil | no pencil, no reason | no chip, no reason | "—" |

PR 1 (owner 2026-12-10): the email column is "no pencil" for every row (email-only accounts show
neither a pencil nor a reason; Google accounts keep their locked reason). PR 2 enables the
`['email']` pencil as in the table. Superseded 2026-12-11: one PR, so the table applies as written.

## Pending email change (provider state)

```text
none ──request──▶ pending(new) ──open link A──▶ pending(new) ──open link B──▶ none (email = new)
  ▲                    │  (one link opened: email unchanged)
  └────────────────────┴── new request replaces pending address
```

The old address signs in throughout `pending`. Expired links leave `pending` until it is replaced.

## Validation rules

| Input | Rule | Message key (auth namespace) |
|---|---|---|
| Name | trim, ≥ 1 | `signUp.errors.displayNameRequired` (reused) |
| Name | ≤ 100 | `signUp.errors.displayNameTooLong` (reused) |
| New email | well-formed (sign-up rule) | existing sign-up email error (reused) |
| New email | ≠ current (case-insensitive) | `account.emailEdit.errors.same` (new) |
| Current password | non-empty | `account.passwordEdit.errors.currentRequired` (new) |
| New password | provider minimum (001 FR-018) | existing sign-up password error (reused) |
| New password again | equals new | existing sign-up mismatch error (reused) |
