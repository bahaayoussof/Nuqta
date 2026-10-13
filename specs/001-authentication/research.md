# Phase 0 Research: Authentication

Revised for the corrected scope (Google + email/password + password recovery + Welcome entry +
Account/Profile + deletion). All technology choices trace to `specs/architecture.md` and
`specs/decisions.md` (including new ADR-018); no `[NEEDS CLARIFICATION]` markers remain in
Technical Context. This document records implementation-pattern research turning those approved
choices into a concrete approach.

## Google sign-in on Expo/React Native via Supabase Auth

- **Decision**: Use Supabase Auth's OAuth provider flow for Google (`supabase.auth.signInWithOAuth`
  with provider `google`), opening the OAuth consent screen via Expo's supported in-app browser
  session (`expo-web-browser`, per ADR-019 — `expo-auth-session` is not used), then letting the Supabase
  client exchange the resulting code for a session.
- **Rationale**: Keeps all OAuth token exchange inside Supabase Auth (ADR-002) rather than a
  custom-built OAuth client — no client-side handling of client secrets, consistent with FR-017
  (no privileged credential in the client) and Principle II (Simplicity/YAGNI).
- **Alternatives considered**: Google's native Android Sign-In SDK directly, then federating the
  token to Supabase — rejected for MVP as it adds a second native integration surface for no
  functional gain over the redirect-based flow; can be revisited later if UX friction is found.
- **Flow type — PKCE with S256** (clarified 2026-10-13, ADR-021): "exchange the resulting code"
  above is the PKCE flow. The Supabase client is configured with `flowType: 'pkce'`; the redirect
  URL is `nuqta://callback`; `signInWithGoogle()` reads the code from the redirect the browser
  session returns and exchanges it itself — no route is involved in that exchange.
  - The challenge method MUST be S256 and the verifier MUST come from a cryptographically secure
    random source. The auth library would otherwise fall back silently to `plain` and to
    `Math.random()` when the runtime has no `crypto`; that fallback is not allowed. `expo-crypto`
    supplies `crypto.getRandomValues` and `crypto.subtle.digest` where the runtime lacks them, the
    client fails to start without them, and `signInWithGoogle()` refuses to open the browser
    unless the authorization URL declares `code_challenge_method=s256`.
  - That adapter is partial (`digest` and `getRandomValues` only). It is not a complete WebCrypto
    implementation; anything else on `crypto.subtle` is unavailable.
  - The flow type is client-wide, so the email-confirmation and password-reset links (US2, US4)
    also return a code instead of tokens, and `callback.tsx` learns the link type from the result
    of the exchange. The verifier is stored on the device that started the flow: **a link opened
    on a different device cannot complete there.** An authorization code can be exchanged once
    only, so exactly one place exchanges any given code.
  - Actual redirect behavior can only be verified in a development build: the `nuqta://` scheme is
    not registered inside Expo Go.

## Email/password sign-up, sign-in, and password recovery via Supabase Auth

- **Decision**: Use Supabase Auth's native email/password provider directly:
  `supabase.auth.signUp({ email, password })` for account creation,
  `supabase.auth.signInWithPassword({ email, password })` for sign-in, and
  `supabase.auth.resetPasswordForEmail(email, { redirectTo })` + `supabase.auth.updateUser({
  password })` for the forgot-password flow (request → emailed link → deep-link return → set new
  password).
- **Rationale**: This is the officially supported, provider-native way to do email/password auth
  with Supabase (ADR-018) — no custom credential storage or hashing is built by this app
  (Principle II, Simplicity/YAGNI); password strength enforcement is whatever Supabase Auth is
  configured to require (FR-018), not a client-invented rule.
- **Alternatives considered**: A custom credentials table with app-side hashing — rejected outright;
  duplicates what Supabase Auth already does securely and would itself need RLS/secret-handling
  design for no benefit.

## Password-reset deep-link return flow

- **Decision**: `resetPasswordForEmail` is configured with a `redirectTo` pointing at an Expo
  deep-link route (e.g. a custom scheme or associated universal/app link) that the app registers
  to resume at a "set new password" screen with the recovery session Supabase attaches to that
  link. The request step (FR-004, FR-025) always returns the same generic confirmation regardless
  of whether the email matches an account, so no account-existence signal leaks from timing or
  response content either.
- **Rationale**: This matches Supabase Auth's documented password-recovery pattern for mobile
  apps (magic-link-style redirect) rather than inventing a custom token/email flow.
- **Alternatives considered**: An in-app one-time-code (OTP) reset instead of an email link —
  possible with Supabase, but a link-based flow was chosen as the more standard/expected UX for
  "forgot password" and needs no separate code-entry screen; can be revisited if link-based deep
  linking proves unreliable on Android during implementation.
- **Open item for task-level implementation**: exact deep-link scheme/URL and Android intent-filter
  configuration are implementation detail, not resolved further here.

## Session persistence and validity checks

- **Decision**: Use the Supabase JS client's built-in session persistence, configured with an
  AsyncStorage-backed storage adapter (the standard React Native pattern for
  `@supabase/supabase-js`). Session validity is checked implicitly on every authenticated request
  (a rejected/expired token surfaces as an auth error from that call) and explicitly once on app
  foreground/open via `supabase.auth.getSession()` — matching FR-008 (no real-time listener
  needed), regardless of which method established the session.
- **Rationale**: Officially supported pattern for Supabase Auth on React Native; satisfies "checked
  on app open / next network call" without custom polling or a websocket listener.
- **Alternatives considered**: Supabase's realtime `onAuthStateChange` push-style listener kept
  always-subscribed for instant invalidation — rejected per FR-008; the simpler request/open-time
  check is sufficient and avoids an always-on subscription.

## Multi-device concurrent sessions

- **Decision**: No server-side single-session enforcement or device-session registry. Each device
  independently holds its own Supabase session/refresh token; no cross-device invalidation logic is
  built, for either sign-in method.
- **Rationale**: Matches FR-009 directly; Supabase Auth supports multiple concurrent sessions per
  user out of the box with no extra configuration.
- **Alternatives considered**: A `sessions` tracking table with device fingerprints to allow
  "sign out everywhere" — explicitly out of scope; would only be considered if a future spec
  requires it.

## Profile bootstrap on first successful account creation

- **Decision**: On first successful sign-in (Google) or sign-up (email/password), create the
  `profiles` row from within the client request path (checked via a "does a profile exist for this
  user id" query, else insert with defaults), guarded by RLS so the insert can only ever target the
  caller's own `id`. Google supplies `email`/`display_name`; email/password sign-up takes them from
  the submitted form (FR-005, FR-020). An idempotent upsert keyed on the user's id avoids duplicate
  rows on retry/race.
- **Rationale**: Avoids needing a server-side trigger/function for MVP (Principle II), while still
  guaranteeing exactly one profile per user (FR-005/FR-006) because the primary key is the auth
  user id itself, shared by both methods.
- **Alternatives considered**: A Postgres trigger on `auth.users` insert that creates the profile
  server-side — more robust against client-side races, but adds a server-side function to
  maintain; deferred unless the client-side upsert proves insufficient during implementation.

## Cross-method identity collision (same email via Google and email/password) — CORRECTED

**Correction (2026-09-15)**: The earlier version of this section asserted Supabase treats
same-email Google and email/password sign-ups as separate, unlinked users by default. That was
wrong. Re-checked against the current official Supabase Auth docs
([Identity Linking](https://supabase.com/docs/guides/auth/auth-identity-linking)) — see Sources.

- **Automatic identity linking (provider-supported, default-on behavior)**: Supabase Auth
  automatically links a new identity to an existing user when the new identity's email matches an
  existing user's **verified** email — this is default behavior, not an opt-in feature, and applies
  across providers (not limited to two OAuth providers; it is the general "same verified email →
  same user" rule). Concretely for this app: if a user already has a Google-based account with a
  verified email (Google-verified emails are treated as verified by Supabase), and later goes
  through email/password sign-up with that same email, the password identity is automatically
  linked onto the **same existing `auth.users` row** once that email/password identity's own
  ownership is established (see confirmation note below) — **not** a second, separate user. The
  same applies in reverse: signing in with Google using an email that already has a confirmed
  email/password account links onto that existing user.
- **Security gate — verified emails only**: automatic linking is intentionally restricted to
  verified emails to prevent "pre-account takeover" (someone else claiming an email before its
  real owner confirms it). When a linkable match is found, Supabase also removes any other
  *unconfirmed* identities previously attached to that target user. This is the direct reason
  Part 2 of this correction (require email confirmation for email/password sign-up) matters here:
  **without requiring the password identity to be confirmed, its email is not "verified" from
  Supabase's perspective, and automatic linking to a same-email Google account would not reliably
  apply.** Requiring email confirmation for email/password sign-up is therefore not just a
  security nicety — it is the mechanism that makes single-profile-per-human work automatically for
  this app.
- **What actually happens on a colliding `signUp` call**: per Supabase's documented behavior, a
  `signUp` call for an email that already belongs to a verified existing user returns an
  **obfuscated response** (shaped like a normal "check your email" success, not an explicit
  "already registered" error) — this is deliberate, to avoid leaking account existence via
  sign-up (the same enumeration concern already applied to password reset, FR-025). The actual
  linking happens when the user completes email confirmation for that sign-up attempt: since the
  email is the same verified address, Supabase links the new password identity onto the existing
  user at that point rather than creating a duplicate profile.
- **Manual linking (`linkIdentity`) — not used here**: a separate, unrelated mechanism where an
  *already signed-in* user explicitly attaches another provider to their account (e.g. a
  "connect Google" button inside Account/Profile), usable even across different emails, and gated
  behind a project setting (`GOTRUE_SECURITY_MANUAL_LINKING_ENABLED`). This app does not build or
  enable a manual-linking UI in MVP — no "connect another sign-in method" flow is planned; only
  the automatic, same-verified-email linking above is relied on.
- **Revised product behavior (decided here)**: This app still does **not** build any custom
  account-merge system. It relies entirely on Supabase's automatic linking. Combined with
  requiring email verification for email/password sign-up (Part 2), the product goal is met:
  **the same verified email via Google and email/password resolves to one nuqta profile**, not
  two. FR-024's "already in use" wording is corrected accordingly (see `spec.md`) — a colliding
  sign-up is not an error case to reject; it is the obfuscated-response path that leads to
  automatic linking once confirmed.
- **Residual edge case — deliberately not solved**: if a user signs up with email/password using
  an email that is *not yet verified anywhere* (no prior Google/verified account), and separately
  someone else later tries Google sign-in with that same address before the first user confirms —
  standard Supabase anti-takeover behavior governs this (no linking to an unconfirmed identity);
  no additional custom handling is built by this app beyond what Supabase already does.
- **Confidence**: High for the documented default-linking-on-verified-email mechanism and the
  security rationale (directly from official docs). Medium for the exact obfuscated-response
  payload shape and the precise moment linking is applied for the OAuth-then-password direction —
  these should be exercised against the actual configured Supabase project during
  implementation/tasks, not assumed further here.

**Sources**: [Identity Linking | Supabase Docs](https://supabase.com/docs/guides/auth/auth-identity-linking), [Supabase Auth: Identity Linking, Hooks, and HaveIBeenPwned integration](https://supabase.com/blog/supabase-auth-identity-linking-hooks)

## Email verification for email/password sign-up

- **Decision**: Require email confirmation before an email/password account gets authenticated
  access. Sign-up creates the Supabase Auth user in an unconfirmed state; Supabase sends a
  confirmation email with a deep-linkable link; the app shows a "check your email" state; the
  confirmation link returns to the app via deep link; only after confirmation does the user gain
  authenticated access (and, per the identity-linking research above, this is also what allows
  automatic linking onto an existing same-email Google account to apply correctly).
- **Rationale**: Per the product clarification, financial/social ledger data warrants confirming
  email ownership before granting access; it is also load-bearing for correct identity-linking
  behavior (see above), and reuses the same deep-link mechanism already being built for password
  reset (`resetPasswordForEmail`/confirmation both use Supabase's email-link + redirect pattern).
- **Alternatives considered**: Grant access immediately and confirm email asynchronously (common
  "soft" pattern) — rejected because it would let a signed-up-but-unconfirmed user into
  authenticated ledger routes, which both weakens the privacy rationale and means automatic
  identity-linking could not be relied upon (the identity isn't verified yet), reintroducing the
  duplicate-profile risk this correction is meant to close.
- **Resend/expired-link handling**: a "resend confirmation email" action is planned for the
  "check your email" screen (rate-limited by Supabase itself); an expired or already-used
  confirmation link shows a clear error with an option to request a new one — the same pattern
  already planned for password-reset links.

## Account deletion architecture

- **Decision**: Account deletion is a client-initiated call that (a) deletes the user's owned
  application rows (or relies on `ON DELETE CASCADE` from `profiles`/`auth.users` — exact FK
  strategy is a data-model/task-level decision) and (b) removes the Supabase Auth user record
  itself, which requires a privileged (service-role) operation. This step MUST run in a trusted
  environment the client merely invokes (a Supabase Edge Function, called with the user's own
  session/JWT for identification, which then uses the service role internally) — never a
  service-role key shipped to the client (FR-017), and this applies identically regardless of
  whether the account used Google or email/password.
- **Rationale**: Deleting an `auth.users` row is not permitted with an anon/user-scoped key by
  design — some trusted intermediary is required. An Edge Function keeps the service-role key
  server-side only, consistent with `specs/security.md`.
- **Alternatives considered**: Only "soft-deleting" the profile and leaving the Auth user intact —
  rejected because ADR-016 requires permanent deletion of owned data, and leaving the Auth identity
  live would let the same identity "sign back in" to a half-deleted state.
- **Partial-failure handling**: The Edge Function performs data deletion and Auth-user removal as
  a single trusted operation; if it fails partway, the account and data MUST remain fully intact
  and usable (edge case in `spec.md`) — the client does not perform any local "assume it worked"
  cleanup on a failed response, and does not retry-delete piecemeal from the client. Exact
  ordering/transactionality inside the Edge Function (e.g. delete app data first, then the Auth
  user, only proceeding to each step after the previous one confirms) is a task-level
  implementation detail, but the contract the client relies on is all-or-nothing from its
  perspective.

## Auth route guards and app entry flow

- **Decision**: A single route-guard concern (`features/auth/routeGuard.ts`) determines, on app
  launch and on navigation, whether the current session is valid, and redirects accordingly:
  no/invalid session → `(auth)` group starting at `welcome`; valid session → `(app)` group. An
  "auth loading" state is shown (not a full app skeleton) while the initial `getSession()` check is
  in flight, per Technical Context performance guidance (no perceptible added delay beyond normal
  launch).
- **Session check that cannot complete** (added 2026-10-13): when `getSession()` fails with
  `network`/`server_error` before any answer exists, the guard resolves to neither group. Both
  layouts render the same shared view (`features/auth/SessionCheckView.tsx`) — the auth-loading
  indicator, or a localized message plus a manual retry — per `spec.md` Edge Cases and
  `DESIGN.md` §43. The session query does not auto-retry (`retry: false`): retries would hold
  the loading state through backoff, against the "no perceptible added delay" guidance; retrying
  is the user's explicit action. Once a check has resolved, a later failed re-check keeps the
  last known answer.
- **Rationale**: Centralizes FR-008/FR-011 enforcement in one place rather than duplicating guard
  logic per screen, consistent with Principle VIII (Clear Responsibility Boundaries).
- **Alternatives considered**: Per-screen ad hoc guards — rejected as duplication-prone and easy to
  miss on a new screen.

## Localization of auth-flow copy

- **Decision**: All Welcome/sign-in/sign-up/forgot-password/Account-Profile strings (including
  validation error messages) are added as new i18next translation keys (Arabic + English) in the
  existing i18n resource structure — no new localization mechanism introduced.
- **Rationale**: Matches Constitution Principle VI and `specs/localization.md` directly.
- **Alternatives considered**: none — direct application of an already-decided pattern.

## Deep-link scheme and redirect URLs (T024, resolved during Phase 3 implementation)

- **Decision**: Custom URL scheme `nuqta` (declared as `expo.scheme` in `app.json`), not
  App Links/Universal Links — simplest option for MVP, no domain/`assetlinks.json` hosting
  required, and Expo's config plugin generates the Android `VIEW`/`BROWSABLE` intent-filter for a
  custom scheme automatically at build time (`expo prebuild`/EAS Build) — no manual
  `android.intentFilters` entry is needed in `app.json` for this choice.
- **Redirect routes**: both Supabase email flows land on the single generic callback route
  (`src/app/(auth)/callback.tsx`, built in Phase 5/US2 — T041), reached via:
  - Signup confirmation: `nuqta://callback` (configure as the `emailRedirectTo` passed to
    `supabase.auth.signUp`, T037)
  - Password recovery: `nuqta://callback` (configure as the `redirectTo` passed to
    `supabase.auth.resetPasswordForEmail`, T054) — `callback.tsx` distinguishes the two by the
    session/link type Supabase attaches, per `plan.md`'s route structure decision.
- **Manual step — external to this repo**: both `nuqta://callback` URLs above must be added to the
  Supabase project's Auth → URL Configuration → Redirect URLs allow-list before T042/T060 can be
  verified against a real project. This is a dashboard action outside the codebase — tracked as an
  external blocker in `.wolf/STATUS.md`, not something a migration or app-config file can do.

## Unresolved / to verify during implementation (not blocking planning)

- Exact obfuscated-response payload shape for a colliding sign-up email, and the precise moment
  Supabase applies automatic linking for the OAuth-then-password direction, under this project's
  specific configuration (see Cross-method identity collision above) — verify against the actual
  Supabase project at implementation time.
- Whether the native runtime already provides `crypto.getRandomValues`, `crypto.subtle.digest` and
  `TextEncoder`, and whether the `expo-crypto`-backed adapter yields `code_challenge_method=s256`
  on a device (ADR-021) — verify in a development build, without logging verifiers, codes or
  tokens. If S256 cannot be produced, T027 is blocked rather than the requirement relaxed.
- What the Android browser session reports when the user closes it, and whether a successful
  return can be misread as a close — verify on a device before relying on the `cancelled` outcome.
