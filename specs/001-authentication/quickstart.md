# Quickstart: Validating Authentication

Manual/E2E validation guide for this feature once implemented. Not implementation code — see
`contracts/` for interface shape and `data-model.md` for schema, both referenced rather than
repeated here.

## Prerequisites

- A Supabase project with Google OAuth **and** email/password providers both enabled (per
  `specs/architecture.md`, ADR-002, ADR-018).
- The `profiles` table created per `data-model.md`, with RLS policies per
  `contracts/rls-policies.md`.
- The account-deletion Edge Function (or equivalent trusted deletion path, per `research.md`)
  deployed.
- The app's deep-link callback route registered and reachable from an email client on the test
  device (handles both password-recovery and signup-confirmation links).
- A test Google account not previously used with the app (first-sign-in case), one previously
  used (returning case), and ability to create fresh email/password test accounts.

## Scenario 1 — New user sign-in via Google (P1, FR-001/FR-005)

1. Launch the app signed out; land on the Welcome screen.
2. Choose "Sign in with Google"; complete consent with a fresh test Google account.
3. **Expect**: authenticated home screen within ~30s (SC-001); `profiles` row created with
   `email`/`display_name` from Google, defaults `locale=ar`, `theme=system`, `currency=EGP`.

## Scenario 2 — Create account via email/password, with required verification (P1, FR-002/FR-005/FR-018-020/FR-026-028)

1. From Welcome, choose "Create account".
2. Enter a fresh email, a password meeting provider requirements, matching confirmation, and a
   display name; submit.
3. **Expect**: no authenticated access yet — a "check your email" state is shown (up to ~90s to
   reach this state, SC-002); no `profiles` row exists yet.
4. Choose "resend" on the check-your-email state → **expect** a new confirmation email sent.
5. Follow the confirmation link/deep-link back into the app.
6. **Expect**: `profiles` row now created with the entered email/display name; authenticated home
   screen shown.
7. Follow an expired/already-used confirmation link instead → **expect** a clear error with an
   option to request a new confirmation email.
8. Repeat step 2 with mismatched password/confirmation → **expect** blocked submission, inline
   error, no account created.
9. Repeat step 2 with a password below the provider's minimum → **expect** blocked submission,
   inline error, no account created.

## Scenario 3 — Sign in via email/password (P1, FR-003)

1. From Welcome, choose "Sign in"; enter the credentials of an existing, confirmed email/password
   account.
2. **Expect**: authenticated into that existing profile.
3. Enter a non-matching email/password combination → **expect** a single generic
   "invalid credentials" error that does not reveal whether the email itself is registered.

## Scenario 4 — Sign-up with an already-registered email resolves to one profile, not a rejection (FR-024/FR-029, SC-009/SC-010)

1. Using an email already registered and verified via Google (Scenario 1), attempt to create an
   account via email/password with that same email, a valid password, confirmation, and display
   name.
2. **Expect**: the same "check your email" state as Scenario 2 (no "already registered" error —
   compare the response to a genuinely fresh email to confirm they're indistinguishable, SC-010).
3. Follow the confirmation link.
4. **Expect**: the user is signed into their **existing** Google-linked profile (not a new one) —
   verify only one `profiles` row exists for this email afterward (SC-009).

## Scenario 5 — Forgot password (P2, FR-004/FR-025)

1. From the sign-in screen, choose "Forgot password"; submit the email of an existing, confirmed
   email/password account.
2. **Expect**: generic confirmation message ("if this email is registered, a reset link was
   sent").
3. Submit an email with no email/password account (unregistered, or Google-only) → **expect** the
   identical generic confirmation message (SC-008).
4. Follow the reset link/deep-link back into the app; land on the separate "reset password"
   screen; set a new password meeting requirements with matching confirmation.
5. **Expect**: password updated; can now sign in with it via the sign-in screen (SC-007).
6. Follow an expired/already-used reset link instead → **expect** a clear error with an option to
   request a new link.

## Scenario 6 — Session persistence and sign-out (FR-007, FR-010, FR-011)

1. While signed in (either method), force-close and reopen the app.
2. **Expect**: still signed in, no credential re-entry (SC-003).
3. Choose "Sign out" (from Account/Profile).
4. **Expect**: app returns to signed-out state (Welcome screen); no previously visible data shown
   (SC-004).

## Scenario 7 — Multi-device concurrent sessions (FR-009)

1. Sign in with the same account on a second device/emulator while the first device stays signed
   in.
2. **Expect**: both devices remain signed in simultaneously; neither is force-signed-out by the
   other's sign-in.

## Scenario 8 — Remote session invalidation detected on next check (FR-008)

1. While signed in, revoke access server-side (e.g. via the Google account's third-party access
   settings, or by invalidating the session directly).
2. Reopen the app (or trigger a network call to the backend).
3. **Expect**: the app detects the invalid session at that point and returns to signed-out state —
   not instantly while the app was already open and idle.

## Scenario 9 — Account/Profile identity view, view-only (P3, FR-022/FR-023)

1. While signed in, open Account/Profile.
2. **Expect**: display name and email are shown as currently stored, with no edit control; sign-out
   and delete-account actions are present; no language/theme/currency controls appear there
   (display-name editing is deferred to the `settings` feature, not present here at all).

## Scenario 10 — Permanent account deletion (P3, FR-013–FR-016)

1. Sign in as a user with at least one `profiles` row (and, once other features exist, some owned
   data).
2. From Account/Profile, request account deletion; **expect** an explicit in-app confirmation step
   describing permanence, with no re-authentication prompt of any kind (Clarification Q4).
3. Cancel at the confirmation step. **Expect**: nothing deleted, still signed in (SC-006).
4. Request deletion again and confirm.
5. **Expect**: the `profiles` row (and any other owned data) is gone immediately (SC-005); the app
   signs the user out automatically (FR-016); signing in again with the same identity creates a
   brand-new profile (Scenario 1 or 2), not a restored one.

## Scenario 11 — Deletion failure leaves account intact (edge case)

1. Simulate a failure during account deletion (e.g. disconnect network mid-request, if the test
   environment allows it).
2. **Expect**: the account and all data remain fully intact and usable — no partially-deleted
   state.

## Out of scope for this guide

- Profile editing (display name, email), language/theme/currency changes — belongs to the future
  `settings` feature (explicitly deferred, not built here).
- Any `persons`/`occasions`/`transactions` data — not created by this feature.
- Manual identity linking (an in-app "connect another sign-in method" flow) — not built in MVP;
  only Supabase's automatic same-verified-email linking is relied on (Scenario 4).
