# Feature Specification: Authentication

**Feature Branch**: `001-authentication`

**Created**: 2026-09-15

**Status**: Draft (scope corrected 2026-09-15 — see note below)

**Input**: User description: "Authentication feature — first feature in the planned MVP order (see specs/README.md), covering welcome/entry, Google sign-in, email/password sign-in and sign-up, forgot-password recovery, persistent session, sign-out, account/profile identity, and permanent account deletion, per specs/product.md, specs/security.md, and specs/decisions.md (ADR-002 Supabase Auth, ADR-016 account deletion)."

**Scope correction note**: An earlier draft of this spec incorrectly scoped MVP authentication as
Google-only. That was a mistake, not an approved decision. Google is **one of two** supported
MVP sign-in methods, alongside email/password (sign-up, sign-in, and password recovery). This
draft corrects that regression; all four Clarifications below (asked against the Google-only
draft) still apply — they concern session/device/deletion behavior, which is unchanged by adding
email/password as a second method.

**Second correction note (2026-09-15)**: A subsequent research pass found this spec's earlier
"cross-method identity collision" wording (FR-024/Assumptions) was based on an incorrect reading
of Supabase's identity behavior — see `research.md`. Supabase automatically links a Google
identity and an email/password identity that share the same **verified** email onto a single
user, provided both are verified — it does not create two separate users by default. This spec is
corrected accordingly, and two related product clarifications were resolved (see the second
Clarifications session below): email/password sign-up requires email verification before access
(which is also what makes the automatic linking above apply reliably), and display-name editing is
explicitly deferred to the `settings` feature rather than silently assumed absent.

## Clarifications

### Session 2026-09-15

- Q: What Google-account fields does nuqta store on the profile? → A: Email + display name (no avatar photo)
- Q: Should nuqta detect a remotely revoked/deleted session in real time, or on next app open / next network call? → A: Detected on next app open or next network call (no real-time push listener)
- Q: Should signing in on a new device sign the user out of other devices, or can the same account stay signed in on multiple devices? → A: Multiple devices can stay signed in concurrently
- Q: Does account deletion require re-confirming with Google (re-auth), or is the in-app confirmation dialog alone sufficient? → A: In-app confirmation dialog only, no re-auth (applies regardless of which method the user signed in with)

### Session 2026-09-15 (Part 2 — identity-linking correction)

- Q: Should email/password account creation require the user to verify their email address before gaining authenticated access to nuqta? → A: Yes, required before access — sign-up creates a pending/unconfirmed account, a confirmation email is sent, a "check your email" state is shown, and authenticated access is granted only after the user confirms via a deep link.
- Q: Is display-name editing after account creation in MVP Authentication/Account scope, deferred to Settings, or intentionally read-only? → A: Deferred to the `settings` feature — Account/Profile in this feature remains view-only, but this is an explicit deferral, not a permanent read-only decision.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sign in with Google (Priority: P1)

A user with a Google account signs in from the Welcome screen, so they can access their personal
ledger without creating a separate password.

**Why this priority**: Nothing else in the app is usable without an authenticated session; Google
sign-in is the fastest path to a working account.

**Independent Test**: Launch the app signed out, choose "Sign in with Google" from the Welcome
screen, complete the Google consent flow, and confirm the user lands on an authenticated area with
their own (initially empty) data.

**Acceptance Scenarios**:

1. **Given** a signed-out user with no prior account, **When** they choose Google sign-in on the
   Welcome screen and complete the Google consent flow, **Then** a new profile is created for them
   (email + display name from Google) and they are taken into the app as an authenticated user.
2. **Given** a signed-out user who already has a Google-based account, **When** they sign in with
   the same Google account, **Then** they are authenticated into their existing profile (no
   duplicate profile is created).
3. **Given** a user mid-sign-in, **When** they cancel or deny the Google consent flow, **Then**
   they remain signed out, return to the Welcome screen, and see a clear way to try again, with no
   partial profile created.

---

### User Story 2 - Create an account with email and password (Priority: P1)

A user without (or not wanting to use) a Google account creates a nuqta account using an email
address and password.

**Why this priority**: Email/password is a first-class, equally required entry path for MVP — not
every user has or wants to use a Google account.

**Independent Test**: From the Welcome screen, choose "Create account", fill in email, password,
password confirmation, and display name, submit, confirm the email via the confirmation link, and
confirm the user lands on an authenticated area with a new profile.

**Acceptance Scenarios**:

1. **Given** a signed-out user on the sign-up screen, **When** they enter a valid email, a
   password meeting the provider's requirements, a matching password confirmation, and a display
   name, and submit, **Then** the account is created in a pending/unconfirmed state (no
   authenticated access yet) and they see a "check your email" state.
2. **Given** a user on the "check your email" state, **When** they open the confirmation link from
   their email, **Then** they are returned to the app, their account becomes confirmed, a profile
   is created (email + entered display name, no Google fields involved) if one doesn't already
   exist for that identity, and they are authenticated into the app.
3. **Given** a user on the "check your email" state, **When** they choose to resend the
   confirmation email, **Then** a new confirmation email is sent (subject to the provider's rate
   limiting).
4. **Given** a user who opens an expired or already-used confirmation link, **When** the app opens
   on that link, **Then** they see a clear error and a way to request a new confirmation email.
5. **Given** a user on the sign-up screen, **When** the password and confirmation do not match,
   **Then** submission is blocked with a clear inline error and no account is created.
6. **Given** a user on the sign-up screen, **When** they enter a password that does not meet the
   provider's minimum requirements, **Then** submission is blocked with a clear inline error
   describing the requirement, and no account is created.
7. **Given** a user on the sign-up screen, **When** they enter an email address that already
   belongs to a verified account (via either method), **Then** they see the same "check your
   email" state as a normal sign-up (no explicit "already registered" error, to avoid revealing
   account existence — see `research.md`); if the account is genuinely theirs, confirming resolves
   to their existing profile rather than creating a duplicate one (per Supabase's automatic
   identity linking on matching verified emails).

---

### User Story 3 - Sign in with email and password (Priority: P1)

A returning user with an email/password account signs back in.

**Why this priority**: Required every time an email/password user returns after signing out or
switching devices — equally core as Google sign-in.

**Independent Test**: From the Welcome screen, choose "Sign in", enter the email/password of an
existing email/password account, submit, and confirm the user lands on their existing profile.

**Acceptance Scenarios**:

1. **Given** a signed-out user with an existing email/password account, **When** they enter the
   correct email and password and submit, **Then** they are authenticated into their existing
   profile.
2. **Given** a signed-out user, **When** they enter an email/password combination that does not
   match any account, **Then** they see a clear, generic error that does not reveal whether the
   email itself is registered.

---

### User Story 4 - Recover a forgotten password (Priority: P2)

A user who signed up with email/password but forgot it requests a reset and regains access.

**Why this priority**: Without this, a forgotten password permanently locks a user out of an
email/password account — a real but less frequent need than sign-in itself.

**Independent Test**: From the sign-in screen, choose "Forgot password", submit an email address,
follow the returned link/deep-link back into the app, set a new password, and confirm the user can
then sign in with it.

**Acceptance Scenarios**:

1. **Given** a signed-out user on the "Forgot password" screen, **When** they submit the email
   address of an existing email/password account, **Then** they receive a generic confirmation
   message ("if this email is registered, a reset link was sent") and a reset email is sent.
2. **Given** a signed-out user, **When** they submit an email that has no email/password account
   (whether unregistered entirely, or registered only via Google), **Then** they see the same
   generic confirmation message — the response must not reveal which case occurred.
3. **Given** a user who follows a valid reset link, **When** they set a new password meeting the
   provider's requirements (with confirmation), **Then** their password is updated and they can
   sign in with it.
4. **Given** a user who follows an expired or already-used reset link, **When** the app opens on
   that link, **Then** they see a clear error and a way to request a new reset link.

---

### User Story 5 - Stay signed in / sign out (Priority: P2)

A signed-in user (via either method) closes and reopens the app without being asked to sign in
again, and can explicitly sign out when they want to.

**Why this priority**: Repeated forced sign-in on every app open would make the app unusable day
to day; explicit sign-out is needed for shared/borrowed devices.

**Independent Test**: Sign in (either method), close and reopen the app (session persists), then
choose "sign out" and confirm the app returns to a signed-out state with no access to prior data
until signing in again.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they close and reopen the app, **Then** they remain signed
   in without re-entering credentials.
2. **Given** a signed-in user, **When** they choose to sign out, **Then** their session ends and
   the app no longer shows any of their data until they sign in again.

---

### User Story 6 - View account/profile identity info (Priority: P3)

A signed-in user opens their Account/Profile screen to see who they're signed in as.

**Why this priority**: Useful confirmation/trust screen, and the home for sign-out and account
deletion, but not required for the app's core value.

**Independent Test**: While signed in, open the Account/Profile screen and confirm it shows the
user's display name and email (and, if useful, which method they signed in with), with sign-out
and delete-account actions available — and no editing controls of any kind.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they open the Account/Profile screen, **Then** they see
   their display name and email as currently stored on their profile, view-only.
2. **Given** a signed-in user on the Account/Profile screen, **When** they look for
   language/theme/currency settings, **Then** they do not find them there — those live in the
   separate Settings feature.
3. **Given** a signed-in user on the Account/Profile screen, **When** they look for a way to edit
   their display name, **Then** they do not find one in this feature — display-name editing is
   explicitly deferred to the Settings feature, not silently omitted.

---

### User Story 7 - Permanently delete account (Priority: P3)

A signed-in user who no longer wants to use nuqta requests deletion of their account and all owned
data, from the Account/Profile screen.

**Why this priority**: Required for user trust and (in many jurisdictions) legal compliance, but
used far less often than sign-in/sign-out.

**Independent Test**: Sign in as a user with some existing data, request account deletion from
Account/Profile, explicitly confirm, and verify the account and all owned data are gone and the
user is signed out with no way to recover the account under the old identity.

**Acceptance Scenarios**:

1. **Given** a signed-in user, **When** they request account deletion, **Then** they see a clear
   explicit in-app confirmation step describing that the action is permanent before anything is
   deleted — with no re-authentication (Google or password) required to proceed.
2. **Given** a user on the deletion confirmation step, **When** they confirm, **Then** their
   account and all owned application data (profile, persons, occasions, transactions) are
   permanently deleted and they are signed out.
3. **Given** a user on the deletion confirmation step, **When** they cancel instead of confirming,
   **Then** no data is deleted and they remain signed in.

---

### Edge Cases

- What happens when the Google sign-in flow fails due to no network connectivity? The app must
  show a clear, non-technical error and let the user retry without losing app state.
- What happens if a user tries to use the app while a sign-in attempt is still in progress? The
  app must prevent access to authenticated areas until sign-in completes.
- What happens if account deletion is requested but fails partway (e.g. connectivity drop)? The
  user must not be left in an ambiguous state — either the deletion completes or the account
  remains fully intact and usable; there is no partially-deleted state.
- What happens when a signed-in session becomes invalid remotely (e.g. Google access revoked,
  password changed elsewhere, or the account was deleted from another device)? The app must detect
  this on the next app open or next network call (not via a real-time push listener) and return
  the user to a signed-out state rather than showing broken or stale authenticated screens.
- What happens when the app-open session check cannot be completed (no connectivity, or the
  backend is failing) while a session is stored on the device? That is not an invalid session
  (FR-007/FR-008): the user is not signed out and is not sent to the Welcome screen. The app shows
  a minimal localized error with a manual "try again" action in place of the auth-loading state,
  and re-runs the check when the user asks. No automatic retry is specified. (Clarified
  2026-10-13.)
- What happens when sign-up is attempted with an email address that already belongs to a verified
  account, whether via Google or email/password? The system does not reveal that the email is
  already in use (same "check your email" state as any sign-up, per FR-029); confirming later
  resolves to the existing account via Supabase's automatic identity linking rather than creating
  a duplicate profile — see `research.md` for the underlying provider-identity behavior this
  relies on.
- What happens when a confirmation or reset email doesn't arrive, or the user wants another one?
  A resend action is available from the "check your email" state (rate-limited by the provider).
- What happens when a password-reset link is expired or already used? The app shows a clear error
  and offers to request a new reset link — no silent failure.
- What happens when a password-reset request is submitted for an email with no email/password
  account (unregistered, or registered only via Google)? The response is identical to the
  success case (generic confirmation message) to avoid revealing account existence.
- What happens if a user abandons a password-reset deep link and opens it much later? Standard
  provider-default link expiry applies — no custom expiry rule is invented for this app.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST allow a user to sign in using Google OAuth.
- **FR-002**: System MUST allow a user to create a new account using an email address and
  password.
- **FR-003**: System MUST allow a user to sign in using an email address and password, for an
  account previously created that way.
- **FR-004**: System MUST let a signed-out user request a password-reset email by submitting their
  email address, and MUST let them set a new password to complete recovery via a returned
  link/deep-link.
- **FR-005**: System MUST create a new user profile automatically on a user's first successful
  account creation via either method: for Google, storing the account's email and display name
  from Google (no avatar photo); for email/password sign-up, storing the entered email and the
  entered display name. Both paths also set default preferences (Arabic language, system theme,
  EGP currency — per `specs/product.md` and `specs/decisions.md` ADR-013).
- **FR-006**: System MUST authenticate a returning user into their existing profile on subsequent
  sign-ins with the same identity (same Google account, or same email/password credentials),
  without creating a duplicate profile.
- **FR-007**: System MUST keep a user signed in across app restarts until they explicitly sign out
  or their session becomes invalid.
- **FR-008**: System MUST check session validity on app open and on network calls to the backend
  (not via a real-time push listener), and MUST transition to a signed-out state as soon as such a
  check finds the session invalid.
- **FR-009**: System MUST allow the same account to be signed in on multiple devices concurrently;
  signing in on a new device MUST NOT sign out or invalidate sessions on other devices.
- **FR-010**: Users MUST be able to explicitly sign out, after which no previously accessible data
  is shown without signing in again.
- **FR-011**: System MUST prevent access to any authenticated area or user data while a user is
  signed out.
- **FR-012**: System MUST scope all data access to the currently authenticated user only, with
  that scoping enforced at the data-storage boundary, not solely in client logic (per
  `specs/security.md`).
- **FR-013**: Users MUST be able to request permanent deletion of their account and all owned
  application data, regardless of which method(s) they used to sign in.
- **FR-014**: System MUST require an explicit in-app confirmation step before executing account
  deletion, clearly communicating that the action is permanent and irreversible (per
  `specs/decisions.md` ADR-016). Re-authentication (Google or password) is NOT required at
  deletion time — the in-app confirmation is sufficient.
- **FR-015**: System MUST NOT retain any owned application data for a deleted account after
  deletion completes — no retention period (per ADR-016).
- **FR-016**: System MUST sign the user out automatically once account deletion completes.
- **FR-017**: System MUST NOT expose any privileged/admin-level credential to the client at any
  point in the sign-in, session, deletion, or password-reset flows (per `specs/security.md`).
- **FR-018**: System MUST validate that a sign-up email is well-formed and that a sign-up/reset
  password meets the auth provider's minimum requirements, without inventing additional password
  complexity rules beyond those requirements.
- **FR-019**: System MUST require a password confirmation field at sign-up (and at password
  reset), blocking submission when it does not match the password field.
- **FR-020**: System MUST require a display name at email/password sign-up (no external source
  supplies one, unlike Google sign-in).
- **FR-021**: System MUST present a Welcome/entry screen to signed-out users offering: sign in
  with Google, sign in with email/password, and create an account with email/password.
- **FR-022**: Users MUST be able to view their own account/profile identity information: display
  name and email as currently stored.
- **FR-023**: The account/profile screen MUST provide access to sign out (FR-010) and to request
  account deletion (FR-013), and MUST NOT include language, theme, or currency editing, nor
  display-name/email editing — display-name editing is explicitly deferred to the separate
  `settings` feature (not built here, and not decided as permanently unavailable).
- **FR-024**: System MUST NOT create a duplicate profile when a user signs up with email/password
  (or signs in with Google) using an email address that already belongs to a verified nuqta
  account — the new identity resolves to the same existing profile (via Supabase's automatic
  identity linking on matching verified emails, per `research.md`), rather than producing a second
  profile.
- **FR-025**: The password-reset request response MUST be identical (a generic confirmation
  message) whether or not the submitted email corresponds to an existing email/password account —
  to avoid account enumeration.
- **FR-026**: System MUST require email confirmation before granting authenticated access to an
  email/password-created account; the account exists in a pending/unconfirmed state until
  confirmed.
- **FR-027**: System MUST show a clear "check your email" state after email/password sign-up (and
  after a sign-up attempt on an already-registered email, per FR-024's no-leak requirement), and
  MUST let the user request the confirmation email be resent.
- **FR-028**: System MUST handle an expired or already-used email-confirmation link with a clear
  error and a way to request a new confirmation email.
- **FR-029**: A sign-up attempt on an email address already belonging to a verified account MUST
  produce the same outward response (the "check your email" state) as a genuinely new sign-up —
  it MUST NOT state that the email is already registered, matching the enumeration-avoidance
  requirement already applied to password reset (FR-025).
- **FR-030**: System MUST NOT grant access to any authenticated ledger route before an
  email/password account is confirmed and a valid session is established.

### Key Entities

- **User / Profile**: The authenticated identity and its app-level record: email and display name
  (sourced from Google at first sign-in, or entered directly at email/password sign-up; no avatar
  photo in either case), plus locale, theme, and currency preference. One profile per authenticated
  user; created on first successful account creation via either method. See `specs/data-model.md`
  (`profiles`) and `specs/domain-model.md`.
- **Session**: The signed-in state of a user on a device, persisting across app restarts until
  explicit sign-out or invalidation, independent of which method established it. Not a
  user-facing entity with its own screen — a supporting concept for this feature's acceptance
  scenarios.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new user can go from "signed out" to "viewing their (empty) authenticated home
  screen" in under 30 seconds via Google sign-in under normal network conditions.
- **SC-002**: A new user can go from "signed out" to "viewing their (empty) authenticated home
  screen" in under 90 seconds via email/password sign-up (allowing time to type credentials),
  under normal network conditions.
- **SC-003**: 100% of returning users who have not signed out are resumed into their session
  automatically on app open, with no repeated credential entry, regardless of sign-in method.
- **SC-004**: 100% of app data becomes inaccessible immediately after a user signs out, verified by
  attempting to view any previously visible data while signed out.
- **SC-005**: 100% of a deleted account's owned data is confirmed inaccessible immediately after
  the user confirms deletion, with no residual access from the same or any other device.
- **SC-006**: Users who cancel sign-in, sign-up, or account deletion mid-flow are left in exactly
  the state they started in (no partial profile, no partial deletion), 100% of the time.
- **SC-007**: 100% of users who successfully complete a password-reset flow can sign in with their
  new password on the first attempt.
- **SC-008**: 100% of password-reset requests, whether or not the email exists, return the same
  generic confirmation, verified by comparing responses for a known and an unknown email.
- **SC-009**: 100% of sign-up attempts on an email that already belongs to a verified account
  result in exactly one profile for that person after confirmation — never two — verified by
  attempting sign-up with an email already used via the other method and confirming only one
  `profiles` row exists afterward.
- **SC-010**: 100% of email/password sign-up attempts on an already-registered email produce the
  same visible response as a genuinely new sign-up (no distinguishable "already registered"
  signal), verified by comparing responses for a fresh email and a colliding one.

## Assumptions

- MVP supports exactly two sign-in/account-creation methods: Google OAuth and email/password. No
  other OAuth providers (Apple, Facebook, etc.) are in scope.
- Password strength rules are whatever the auth provider (Supabase Auth) enforces by default; this
  spec does not invent additional complexity requirements (e.g. no custom "must contain a symbol"
  rule) beyond the provider's minimum.
- A display name is required at email/password sign-up because, unlike Google sign-in, no external
  source supplies one automatically.
- Default profile preferences on creation (either method) are Arabic language, system theme, and
  EGP currency, matching `specs/product.md` and `specs/decisions.md` (ADR-013); these are
  changeable later via the separate `settings` feature, not part of this spec.
- Session persistence, refresh, and invalidation rely on Supabase Auth's supported client session
  mechanism (per `specs/security.md`) rather than any custom-built token handling — this spec
  describes required user-facing behavior, not the underlying mechanism.
- Account deletion in this spec covers the user-facing flow and outcome (explicit confirmation,
  permanent removal, automatic sign-out); the exact backend deletion mechanics (e.g. cascade order,
  Supabase Auth user removal) are an implementation concern for `/speckit-plan`, not this spec, per
  `specs/security.md`.
- The same email used via Google and separately via email/password does **not** result in two
  separate nuqta profiles: Supabase's automatic identity linking (default behavior for matching
  **verified** emails, per `research.md`) resolves both to the same underlying account. This app
  builds no custom account-merging system — it relies entirely on that provider-supported
  behavior, which is precisely why requiring email confirmation for email/password sign-up
  (FR-026) matters: it is what makes the new identity "verified" and thus linkable.
- The Account/Profile screen is scoped to identity information and account-level actions
  (display name, email, sign out, delete account) only, and is **view-only** in this feature.
  Display-name editing is explicitly **deferred to the `settings` feature** (a confirmed product
  decision, not a silent omission) — see Clarifications, Part 2. Language, theme, and currency
  editing remain entirely in the separate `settings` feature (per `specs/README.md` §Planned
  Feature Order) — this spec does not move that experience into Account/Profile.
- This feature's scope is: Welcome/entry, Google sign-in, email/password sign-in and sign-up
  (with required email confirmation), password recovery, session persistence/sign-out,
  account/profile identity viewing, and permanent account deletion. It does not include profile
  *editing* (changing display name/email after creation) or any settings UI — those belong to the
  later `settings` feature.
