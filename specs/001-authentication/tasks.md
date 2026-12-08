---

description: "Task list template for feature implementation"
---

# Tasks: Authentication

**Input**: Design documents from `/specs/001-authentication/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md (all present)

**Revision note (2026-09-15)**: Revised per `/speckit-analyze` findings. Added: a Design-System
Foundation phase (resolves C1 — `files/design/DESIGN.md` is now the approved baseline, no longer
a placeholder, but no primitives/tokens existed yet), an RLS isolation test placed immediately
after RLS setup (resolves G1), an explicit deep-link configuration task plus two verification
tasks (resolves G2), a reworded first-increment label (fixes I1), inline i18next requirements on
every screen task instead of deferred-to-Polish (fixes I3), explicit DB-default reliance on
profile bootstrap (fixes U1), and a reverse-direction identity-linking test (item 7, optional
low-cost addition). All task IDs below are renumbered from the previous version; there is no
partial/old numbering left in this file.

**Tests**: Included — `plan.md` §Testing and `specs/testing-strategy.md` commit this feature to unit tests for domain-ish logic (profile bootstrap, session validity, schemas) and component/integration tests for every screen/flow (Constitution Principle VII, Test Critical Behavior).

**Organization**: Tasks are grouped by user story (US1–US7, priorities from `spec.md`) to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1–US7)
- Include exact file paths in descriptions

## Path Conventions

Single Expo Router mobile app, per `plan.md` §Project Structure:
- `src/app/(auth)/...` — signed-out screens
- `src/app/(app)/...` — signed-in screens
- `src/features/auth/...` — hooks, schemas, route guard
- `src/services/auth/...` — the only Supabase-touching module
- `src/design-system/...` — shared tokens and primitives (Button, TextInput, Dialog, AppHeader, Toast)
- `src/types/...`, `src/i18n/...` — shared types and translations
- `supabase/migrations/...`, `supabase/functions/...` — backend schema/Edge Functions
- `tests/unit/...`, `tests/integration/...` — test files

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization — this is the first feature in a greenfield repo, so the base project doesn't exist yet.

- [X] T001 Initialize Expo + TypeScript (strict mode) project with the proposed source structure (`src/app`, `src/features`, `src/services`, `src/design-system`, `src/hooks`, `src/lib`, `src/i18n`, `src/types`) per `specs/architecture.md`
- [X] T002 [P] Configure ESLint/Prettier/TypeScript strict config per `specs/architecture.md`
- [X] T003 [P] Install and configure the approved stack needed by this feature: `expo-router`, `@supabase/supabase-js`, `@tanstack/react-query`, `zustand`, `react-hook-form`, `zod`, `i18next`/`react-i18next`, `@react-native-async-storage/async-storage`, `lucide-react-native` (per `specs/architecture.md` approved stack — no other libraries)
- [X] T004 Configure Supabase URL/anon-key environment variables for the client (no service-role key anywhere in client config, per FR-017) in app config

---

## Phase 2: Design-System Foundation

**Purpose**: Resolves analysis finding **C1**. `files/design/DESIGN.md` is now the approved baseline (populated — see its own header: "Status: Approved baseline for implementation"), but no design-system tokens or shared primitives exist anywhere in the repo yet, and every Authentication screen task assumes they do. This phase builds only the minimal primitives this feature needs, straight from the approved DESIGN.md — nothing screen-specific.

**⚠️ CRITICAL GATE**: No Authentication screen/UI task (Phase 4 onward) may begin until this phase is complete. If `files/design/DESIGN.md` is ever found reverted to a placeholder before these tasks are done, STOP — do not invent token values or component visuals from memory, per DESIGN.md's own instruction and `specs/design-system.md`.

- [X] T005 Confirm `files/design/DESIGN.md` is present and approved (not a placeholder) before proceeding; treat it, together with the approved Component Showcase, as the visual source of truth for every task in this phase and every screen task after it (per DESIGN.md §2 Source of Truth)
- [X] T006 [P] Define typed design tokens in `src/design-system/tokens.ts`: color roles (§5 — `background`, `surface`, `surfaceSubtle`, `textPrimary/Secondary/Muted`, `divider`, `primary`, `primaryText`, `received`, `receivedSurface`, `paid`, `paidSurface`, `neutral`, `neutralSurface`, `destructive`, `destructiveSurface`, `focus`, `error`, `success`), spacing, typography scale (§8), radius (§7 — including the locked `badge-radius = 4px`), elevation (§6 — e.g. `elevation-1`), motion, icon sizing, component sizing — values taken directly from DESIGN.md and the approved Component Showcase; no invented numbers
- [X] T007 [P] Implement the shared `Button` primitive in `src/design-system/Button.tsx` per DESIGN.md §11: variants `primary`, `secondary`, `neutral`, `destructive-outline`; token-driven; one implementation reused everywhere (no screen-specific button styles) — depends on T006
- [X] T008 [P] Implement the shared `TextInput` primitive (base of the one shared input family) in `src/design-system/TextInput.tsx` per DESIGN.md §10: no permanent visible border, neutral surface, subtle elevation, shared radius/padding/label/helper-error style, focus ring/error ring states — this is what every Authentication email/password/display-name field uses; no auth-specific input variant is created — depends on T006
- [X] T009 [P] Implement the shared `Dialog` primitive in `src/design-system/Dialog.tsx` per DESIGN.md §23: cancel + destructive-confirm actions, destructive action using the `Button` destructive-outline style — used by account-deletion confirmation (US7) — depends on T006, T007
- [X] T010 [P] Implement the shared `AppHeader` primitive in `src/design-system/AppHeader.tsx` per DESIGN.md §18: consistent title alignment, back/close action, safe-area handling, correct RTL behavior — used by the Account/Profile screen (US6), which DESIGN.md §36 places as a non-root sub-screen needing back navigation (Welcome/Sign In/Sign Up/Forgot/Reset do **not** list an AppHeader requirement in DESIGN.md §37–41, so it is not built into those screens) — depends on T006
- [X] T011 [P] Implement the shared Toast/feedback primitive in `src/design-system/Toast.tsx` per DESIGN.md §24/§43: short, localized, non-blocking success/error feedback, one visual structure reused everywhere — used for account-deletion outcome feedback (US7) and confirmation/reset-email "sent"/"resent" feedback (US2/US4) — depends on T006
- [X] T012 Review T007–T011 against DESIGN.md and Constitution Principle V ("one purpose = one shared component"): confirm none of them introduce an Authentication-specific visual variant and each is genuinely reusable by later features (e.g. `persons`, `settings`) — no code changes expected if T007–T011 were built correctly, this is a verification checkpoint

**Checkpoint**: Design-system primitives + tokens ready. No screen task past this point may hardcode a color/spacing/radius value or build a one-off visual component.

---

## Phase 3: Foundational (Backend, Session, Deep-Link Config)

**Purpose**: Core backend/session infrastructure and configuration that MUST be complete before ANY user story can be implemented.

**⚠️ CRITICAL**: No user story work can begin until this phase (and Phase 2) is complete.

- [X] T013 Create `profiles` table migration in `supabase/migrations/0001_create_profiles.sql` with columns per `data-model.md`: `id uuid primary key references auth.users(id)`, `email text not null`, `display_name text not null`, `locale text not null default 'ar'` (allowed values `ar`, `en`), `theme text not null default 'system'` (allowed values `light`, `dark`, `system`), `currency text not null default 'EGP'`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`
- [X] T014 [P] Enable Row Level Security and write `select`/`insert`/`update` policies scoped to `id = auth.uid()` for `profiles` in `supabase/migrations/0002_profiles_rls.sql`, per `contracts/rls-policies.md` (an `id`-scoped `delete` policy MAY also be added for defense-in-depth, per that contract) — depends on T013
- [X] T015 [P] **(resolves G1)** Integration/security test for `profiles` RLS isolation in `tests/integration/auth/rls-isolation.test.ts`, run immediately after RLS setup, not deferred to Polish. Must verify at minimum: (a) user A can read their own profile; (b) user A cannot read user B's profile; (c) user A cannot update user B's profile; (d) user A cannot insert/modify a row with an `id` other than their own authenticated user id — depends on T014
- [X] T016 [P] Define `Profile` and `Session` domain types in `src/types/auth.ts` (`Profile`: id, email, displayName, locale, theme, currency, createdAt, updatedAt; `Session`: wraps the Supabase session) per `data-model.md`
- [X] T017 [P] Scaffold empty i18n auth-namespace resource files `src/i18n/locales/en/auth.json` and `src/i18n/locales/ar/auth.json` with key groups for `welcome`, `signIn`, `signUp`, `forgotPassword`, `resetPassword`, `account` (Constitution Principle VI, `specs/localization.md`) — every screen task below adds its real keys here as it is built, not afterward
- [X] T018 Initialize the Supabase client with an AsyncStorage-backed session storage adapter in `src/services/auth/supabaseClient.ts` per `research.md` §Session persistence and validity checks
- [X] T019 Implement `getSession()` and `signOut()` in `src/services/auth/authRepository.ts` per `contracts/auth-service.md` — method-agnostic session check (FR-008) and local-only sign-out (FR-009, FR-010); `getSession()` returns `null` only for signed-out/confirmed-invalid and fails with typed `network`/`server_error` otherwise, refreshing once on a profile-request 401 before treating the session as invalid (contract clarification 2026-10-13, FR-007) — depends on T018
- [X] T020 Implement the `useAuth` session-state hook (wraps `getSession` in one shared TanStack Query entry, no automatic retry; exposes `session`/`profile`/`loading`/`error`/`refresh`) in `src/features/auth/useAuth.ts` — depends on T019
- [X] T021 Implement route-guard logic in `src/features/auth/routeGuard.ts`: no/invalid session → redirect into `(auth)` starting at `welcome`; valid session → redirect into `(app)` (per `research.md` §Auth route guards, FR-011) — depends on T020
- [X] T022 Wire the route guard into `src/app/(auth)/_layout.tsx` and `src/app/(app)/_layout.tsx`, showing a lightweight auth-loading state while the initial `getSession()` check is in flight (Technical Context performance guidance) and a minimal localized error with a manual retry when that check cannot be completed (`spec.md` Edge Cases) — both through the single shared `src/features/auth/SessionCheckView.tsx`, not per-layout copies — depends on T021
- [X] T023 Create a static Welcome screen shell (title/logo, using the shared `Button` primitive from T007 for its eventual actions, localized via i18next keys added to `src/i18n/locales/{en,ar}/auth.json` from the start — no hardcoded strings) in `src/app/(auth)/welcome.tsx` (FR-021 scaffold) — depends on T007, T017, T022
- [X] T024 **(resolves G2)** Configure deep-link handling, needed before any callback-route implementation: (a) choose and document the app's URL scheme (e.g. a custom scheme, or App Links/Universal Links if preferred — the project MUST choose and document this during implementation; it is not fixed here) in Expo config; (b) configure the corresponding Android intent-filter behavior for that scheme; (c) add the app's redirect URL(s) to the Supabase Auth redirect allow-list; (d) configure the specific signup-confirmation redirect and password-reset redirect URLs Supabase will use. Document the chosen scheme and URLs in `research.md`. — depends on T018

**Checkpoint**: Foundation ready — design-system, backend/session infra, and deep-link configuration are all complete. User story implementation can now begin.

---

## Phase 4: User Story 1 - Sign in with Google (Priority: P1) 🎯 First Increment

**Note on scope**: This phase delivers Google sign-in only. Per `spec.md` and `specs/product.md`, it is **one of seven required stories** that together make up the complete Authentication MVP — it is the first implementation increment, not a stand-in for the finished feature. Do not treat completion of this phase alone as "Authentication is done."

**Goal**: A user with a Google account signs in from Welcome and lands authenticated with a bootstrapped profile.

**Independent Test**: Launch signed out, choose "Sign in with Google", complete consent, confirm authenticated landing with own (empty) data.

### Tests for User Story 1

- [X] T025 [P] [US1] Integration test: Google sign-in happy path (fresh account → profile created with Google email/display name → authenticated) in `tests/integration/auth/google-sign-in.test.tsx`
- [X] T026 [P] [US1] Integration test: cancelling/denying the Google consent flow leaves the user signed out at Welcome with no partial profile created in `tests/integration/auth/google-sign-in-cancel.test.tsx`

### Implementation for User Story 1

- [X] T027 [US1] Implement `signInWithGoogle()` in `src/services/auth/authRepository.ts`: start Supabase's Google OAuth flow; ensure a `profiles` row exists for the resulting user id (create-if-missing using Google's email/display name; **omit `locale`, `theme`, and `currency` from the insert so the database defaults from T013 apply — do not re-specify `ar`/`system`/`EGP` in client code**, per U1) — return `{ session, profile }` (FR-001; automatic-linking note from FR-024 applies here per `contracts/auth-service.md`) — depends on T019, T014, T018, T024
  - **Clarified 2026-10-13 (ADR-019, ADR-021, `contracts/auth-service.md`)** — acceptance criteria:
    - Flow: PKCE, redirect `nuqta://callback`; the consent page opens through `expo-web-browser`; this method exchanges the returned code once. No route, hook or screen is added by this task.
    - `src/services/auth/supabaseClient.ts` (a T018 file) is changed by this task only to: set `flowType: 'pkce'`; supply `crypto.getRandomValues` and `crypto.subtle.digest` from `expo-crypto` where the runtime lacks them; fail at client creation if either function or `TextEncoder` is missing. That adapter is partial and is not a WebCrypto implementation.
    - Fail closed: if the authorization URL does not declare `code_challenge_method=s256`, the browser is not opened and the method fails with `server_error`. Never `plain`, never a `Math.random()` verifier.
    - Profile: a new row takes Google's display name, or the Google email when Google provides none; an existing row is never modified.
    - Typed failures: `cancelled` (browser closed or consent denied), `network`, `provider_error`, `server_error`; a failed or cancelled attempt leaves no session and no profile row.
    - Unit test `tests/unit/auth/pkce.test.ts`, run against the real auth library with a placeholder project URL, in-memory storage and no network: the generated authorization URL declares `s256`; its challenge equals the base64url SHA-256 of the stored verifier; the verifier was produced through `getRandomValues` and `Math.random` was not called; with the cryptographic functions missing, client creation fails; with a `plain` URL the browser is not opened. The test prints no verifier, code or token.
    - Not provable by mocks: S256 on a real device and the real redirect — both need a development build (see `research.md` §Unresolved).
- [X] T028 [US1] Add a "Sign in with Google" button (using the shared `Button` primitive) to `src/app/(auth)/welcome.tsx`, wired through `useAuth`, handling cancel/network/provider errors by returning to Welcome with a clear retry affordance and no partial profile — all copy via i18next keys in `src/i18n/locales/{en,ar}/auth.json`, no hardcoded strings — depends on T023, T027
- [X] T029 [P] [US1] Add localized error copy (user-cancelled, network, provider error) for Google sign-in to `src/i18n/locales/{en,ar}/auth.json` and map repository error categories to it in `useAuth.ts` — depends on T027
- [X] T030 [P] [US1] Unit test: profile-bootstrap create-if-missing is idempotent on retry (no duplicate row) in `tests/unit/auth/profileBootstrap.test.ts` — depends on T027

**Checkpoint**: User Story 1 fully functional and independently testable (first increment).

---

## Phase 5: User Story 2 - Create an account with email and password (Priority: P1)

**Goal**: A user creates an account with email/password; access is granted only after email confirmation, and a same-verified-email collision (in either direction) resolves to one profile instead of a duplicate.

**Independent Test**: From Welcome, choose "Create account", submit valid fields, confirm via email link, land authenticated with a new profile.

### Tests for User Story 2

- [X] T031 [P] [US2] Integration test: sign-up happy path — submit → pending "check your email" state → confirm via deep link → profile created → authenticated in `tests/integration/auth/sign-up.test.tsx`
- [X] T032 [P] [US2] Integration test: mismatched password/confirmation blocks submission with inline error, no account created in `tests/integration/auth/sign-up-validation.test.tsx`
- [X] T033 [P] [US2] Integration test: sign-up on an email already verified via Google returns the identical "check your email" response as a fresh email (no distinguishable signal); confirming resolves to the existing Google-linked profile, not a new one in `tests/integration/auth/sign-up-collision.test.tsx`
- [X] T034 [P] [US2] **(item 7 — reverse identity-linking direction)** Integration test: given an existing, confirmed email/password account, signing in with Google using that same verified email resolves to the same profile/auth user (not a new one) in `tests/integration/auth/google-links-existing-password-account.test.tsx` — depends on T027 (US1's `signInWithGoogle`) and T038 below (needs a confirmed email/password account to exist first); no custom merge logic is added — this only verifies Supabase's automatic linking, per `research.md`
- [X] T035 [P] [US2] Unit test: sign-up Zod schema — email well-formed, password meets configured minimum, password confirmation must equal password, display name required non-empty — in `tests/unit/auth/signUpSchema.test.ts`

### Implementation for User Story 2

- [X] T036 [P] [US2] Define the sign-up Zod schema in `src/features/auth/schemas.ts`: `email` (well-formed, required), `password` (provider-minimum only, no invented complexity rules per FR-018), `passwordConfirmation` (`refine` equal to `password`, FR-019), `displayName` (required, non-empty, reasonable max length, FR-020)
- [X] T037 [US2] Implement `signUpWithPassword({ email, password, displayName })` in `src/services/auth/authRepository.ts`: creates an unconfirmed Supabase identity and triggers the confirmation email; returns `{ status: 'pending_confirmation' }` with no session/profile yet and no distinguishable "already in use" error, whether the email is new or already verified elsewhere (FR-026, FR-029) — depends on T018
- [X] T038 [US2] Implement `completeSignUpConfirmation()` in `src/services/auth/authRepository.ts`: on confirmation, ensure a `profiles` row exists for the resulting user id (create-if-missing using the sign-up form's email/display name — **omitting `locale`/`theme`/`currency` so DB defaults apply, per U1** — or leave an existing Google-linked profile untouched if automatic identity linking attached this identity to it) then return `{ session, profile }` (FR-005, FR-024) — depends on T037
- [X] T039 [US2] Build the sign-up form screen (React Hook Form + Zod, using the shared `TextInput`/`Button` primitives) in `src/app/(auth)/sign-up.tsx`: email, password, password confirmation, display name fields with inline validation errors — all labels/errors via i18next keys added to `src/i18n/locales/{en,ar}/auth.json` as this screen is built, no hardcoded strings — depends on T036, T008, T007
- [X] T040 [US2] Add the inline "check your email" pending state and resend action (using the Toast/feedback primitive for the "resent" confirmation) to `src/app/(auth)/sign-up.tsx` (FR-027) — i18next keys, no hardcoded strings — depends on T037, T039, T011
  - **Verified 2026-12-08**: rendered screen in `tests/integration/auth/sign-up-callback-screens.test.tsx` — valid submit turns the screen into the pending state for that email (`signUp.pending.title`/`body`); Resend calls `resendConfirmationEmail({ email })` and shows the shared `Toast` with `signUp.pending.resent`; a rate-limited resend shows `signUp.pending.errors.rateLimited` inline and no Toast. Repository side (re-send with the app redirect, rate limit → `rate_limited`) in `tests/integration/auth/sign-up.test.tsx`. Keys present in `ar` and `en` `auth.json`. Sending a real email is T042/T079.
- [X] T041 [US2] Implement the deep-link callback route `src/app/(auth)/callback.tsx`: inspect the returned link/session type; on a signup-confirmation type, call `completeSignUpConfirmation()` and let the route guard proceed into `(app)`; on an expired/already-used link, show a clear i18next-localized error with a "request new confirmation email" action (FR-028) — depends on T038, T021, T024
  - **Clarified 2026-10-13 (ADR-021)**: the client uses PKCE, so the link arrives carrying a code, not tokens, and the link type comes from the result of the exchange. Acceptance criteria added: (a) a code is exchanged exactly once — this route must not exchange a code that belongs to a Google sign-in browser session still in progress (T027 owns that exchange); (b) a link opened on a device that did not start the flow has no stored verifier and cannot complete — it is shown the same clear error and "request new confirmation email" action as an expired link; the error category for that case must be named in `contracts/auth-service.md` before this task starts; (c) this route uses no `crypto.subtle` API beyond what ADR-021's partial adapter provides.
  - **Resolved 2026-10-19 (user-approved)**: the wrong-device case is `link_expired_or_used`; the exchange is the new repository method `exchangeEmailLinkCode({ code })` → `{ type: 'signup' | 'recovery' }` (`contracts/auth-service.md`).
  - **Verified 2026-12-08**: rendered route in `tests/integration/auth/sign-up-callback-screens.test.tsx` — a sign-up link's code is exchanged exactly once (a remount does not exchange it again) and handed to `completeSignUpConfirmation()`; (a) while a Google sign-in is in flight its code is not exchanged here; a recovery link goes to `reset-password`; Supabase `?error=` and a refused code (expired, used, or (b) opened on another device → `link_expired_or_used`) show `callback.errors.linkExpired` with "request new confirmation email" (→ sign-up). Exchange → profile → session entry → guard into `(app)` in `tests/integration/auth/sign-up.test.tsx` (email link callback block). (c) `crypto.subtle` is used only by ADR-021's adapter in `src/services/auth/supabaseClient.ts`. The real-link success path on a device is T042.
- [ ] T042 [US2] **(resolves G2 verification — signup side)** Verify against a real/staging Supabase project: (a) a signup-confirmation email link opens the app via the scheme configured in T024; (b) `callback.tsx` routing receives the expected `signup`/confirmation session type; (c) the user lands authenticated per T041 — depends on T024, T041
  - **Blocked 2026-12-08** (not run): needs (1) a fresh, never-confirmed email address whose inbox the user can read — Supabase's built-in mailer sends only to project team members, about 2 emails per hour; (2) the user's OK to create that auth user + profile in the only Supabase project (`niekogblyvzkoeoemdpb`, DEV); (3) the user to pass the link from the email so it is opened **on the phone that started the sign-up** (the PKCE verifier lives there; any other device gets `link_expired_or_used` by design).
- [X] T043 [US2] Add a "Create account" link (shared `Button`/link style, i18next keys) on `src/app/(auth)/welcome.tsx` routing to `sign-up.tsx` (FR-021) — depends on T023, T039

**Checkpoint**: User Stories 1 AND 2 both work independently, including both directions of identity linking.

---

## Phase 6: User Story 3 - Sign in with email and password (Priority: P1)

**Goal**: A returning email/password user signs back in.

**Independent Test**: From Welcome, choose "Sign in", enter existing email/password credentials, land on the existing profile.

### Tests for User Story 3

- [X] T044 [P] [US3] Integration test: sign-in with correct email/password authenticates into the existing profile in `tests/integration/auth/sign-in.test.tsx`
- [X] T045 [P] [US3] Integration test: sign-in with a non-matching combination shows one generic error that does not reveal whether the email is registered in `tests/integration/auth/sign-in-invalid.test.tsx`

### Implementation for User Story 3

- [X] T046 [P] [US3] Define the sign-in Zod schema in `src/features/auth/schemas.ts`: `email` (well-formed, required), `password` (non-empty — correctness is verified server-side, not re-validated client-side)
- [X] T047 [US3] Implement `signInWithPassword({ email, password })` in `src/services/auth/authRepository.ts`, mapping every failure mode ("no such account" and "wrong password") to a single generic `invalid_credentials` error (FR-003) — depends on T018
- [X] T048 [US3] Build the sign-in form screen (React Hook Form + Zod, shared `TextInput`/`Button` primitives) in `src/app/(auth)/sign-in.tsx` — i18next keys added as this screen is built, no hardcoded strings — depends on T046, T047, T008, T007
- [X] T049 [US3] Add a "Sign in" link on `src/app/(auth)/welcome.tsx` routing to `sign-in.tsx` (FR-021) — depends on T023, T048

**Checkpoint**: All three P1 stories (Welcome entry fully wired) work independently.

---

## Phase 7: User Story 4 - Recover a forgotten password (Priority: P2)

**Goal**: A user who forgot their email/password credentials requests a reset and regains access.

**Independent Test**: From sign-in, choose "Forgot password", submit email, follow the returned link, set a new password, sign in with it.

### Tests for User Story 4

- [X] T050 [P] [US4] Integration test: forgot-password request returns an identical generic response for a known vs. an unknown email in `tests/integration/auth/forgot-password.test.tsx`
- [X] T051 [P] [US4] Integration test: completing reset with a valid link sets the new password and a subsequent sign-in succeeds with it in `tests/integration/auth/reset-password.test.tsx`
- [X] T052 [P] [US4] Integration test: an expired/already-used reset link shows a clear error with a "request new link" option in `tests/integration/auth/reset-password-expired.test.tsx`

### Implementation for User Story 4

- [X] T053 [P] [US4] Define the forgot-password-request Zod schema (`email`, well-formed) and reset-password-completion Zod schema (`newPassword` provider-minimum, `passwordConfirmation` refine-equal) in `src/features/auth/schemas.ts`
- [X] T054 [US4] Implement `requestPasswordReset({ email })` in `src/services/auth/authRepository.ts`: always the same generic success outcome regardless of whether the email matches an account (FR-004, FR-025) — depends on T018
- [X] T055 [US4] Implement `completePasswordReset({ newPassword })` in `src/services/auth/authRepository.ts` using the recovery session attached by the deep link (FR-004) — depends on T018
- [X] T056 [US4] Implement the `usePasswordReset` hook wrapping request/complete calls in `src/features/auth/usePasswordReset.ts` — depends on T054, T055
- [X] T057 [US4] Build the forgot-password request screen (email field, shared `TextInput`/`Button`, concise inline success feedback per DESIGN.md §40) in `src/app/(auth)/forgot-password.tsx` — i18next keys added as this screen is built, no hardcoded strings — depends on T053, T056, T008, T007
- [X] T058 [US4] Build the reset-password completion screen (new password + confirmation fields, shared `TextInput`/`Button`) in `src/app/(auth)/reset-password.tsx` — i18next keys added as this screen is built, no hardcoded strings — depends on T053, T056, T008, T007
- [X] T059 [US4] Extend `src/app/(auth)/callback.tsx` to handle the `recovery` link type by routing to `reset-password.tsx` with the recovery session, and to show a clear i18next-localized error + "request new link" action for an expired/used recovery link — depends on T041, T058, T024
- [X] T060 [US4] **(resolves G2 verification — reset side)** Verify against a real/staging Supabase project: (a) a password-reset email link opens the app via the scheme configured in T024; (b) `callback.tsx` routing receives the expected `recovery` session type; (c) the user lands on `reset-password.tsx` per T059 — depends on T024, T059
- [X] T061 [US4] Add a "Forgot password" link on `src/app/(auth)/sign-in.tsx` routing to `forgot-password.tsx` — depends on T048, T057

**Checkpoint**: Password recovery works independently alongside US1–US3.

---

## Phase 8: User Story 5 - Stay signed in / sign out (Priority: P2)

**Goal**: Sessions persist across restarts (either method) and can be explicitly ended.

**Independent Test**: Sign in, force-close/reopen (still signed in), sign out (returns to signed-out with no residual data access).

### Tests for User Story 5

- [X] T062 [P] [US5] Integration test: session persists across a simulated app restart with no re-prompt in `tests/integration/auth/session-persistence.test.tsx`
- [X] T063 [P] [US5] Integration test: sign-out clears the session and blocks access to previously visible data in `tests/integration/auth/sign-out.test.tsx`
- [X] T064 [P] [US5] Unit test: session-validity check transitions to signed-out when a check finds the session invalid, with no real-time listener involved (FR-008) in `tests/unit/auth/sessionValidity.test.ts`

### Implementation for User Story 5

- [X] T065 [US5] Add a sign-out action to `useAuth` (calls `authRepository.signOut()`, clears TanStack Query cache) in `src/features/auth/useAuth.ts` — depends on T019, T020
- [X] T066 [US5] Wire the session-validity check into `routeGuard.ts` on app open and on backend network calls, transitioning to signed-out on an invalid session (FR-008) — depends on T021
- [X] T067 [P] [US5] Unit test asserting `signInWithGoogle`/`signInWithPassword` never call any session-revocation API (i.e. multi-device concurrent sessions are never invalidated by a new sign-in, FR-009) in `tests/unit/auth/noCrossDeviceInvalidation.test.ts`

**Checkpoint**: Session lifecycle (persistence, validity check, sign-out, multi-device) complete.

---

## Phase 9: User Story 6 - View account/profile identity info (Priority: P3)

**Goal**: A signed-in user can see their identity info on a view-only Account/Profile screen.

**Independent Test**: Open Account/Profile while signed in; see display name/email, sign-out and delete actions, no edit controls of any kind.

### Tests for User Story 6

- [X] T068 [P] [US6] Integration test: Account/Profile shows display name + email view-only, with no display-name/email edit controls and no language/theme/currency controls in `tests/integration/auth/account-profile-view.test.tsx`

### Implementation for User Story 6

- [X] T069 [US6] Build the view-only Account/Profile screen in `src/app/(app)/account/index.tsx` using the shared `AppHeader` (back navigation, per DESIGN.md §36) and `Button` primitives: display name + email from `useAuth`'s profile, sign-out button, delete-account entry point — no editing controls of any kind (FR-022, FR-023) — i18next keys added as this screen is built, no hardcoded strings — depends on T020, T065, T010, T007
- [X] T070 [US6] Complete the localized `account` namespace copy in `src/i18n/locales/{en,ar}/auth.json` (extends the keys added inline in T069; this task closes out any remaining copy, it is not the first time localization is added) — depends on T017, T069

**Checkpoint**: Identity view complete.

---

## Phase 10: User Story 7 - Permanently delete account (Priority: P3)

**Goal**: A signed-in user can permanently delete their account and all owned data via in-app confirmation only.

**Independent Test**: Request deletion from Account/Profile, confirm, verify account/data gone and user signed out; verify cancel and failure paths leave the account intact.

### Tests for User Story 7

- [X] T071 [P] [US7] Integration test: delete-account confirmation blocks until explicit confirm; cancelling leaves the account fully intact and still signed in in `tests/integration/auth/delete-account-confirm.test.tsx`
- [X] T072 [P] [US7] Integration test: confirmed deletion removes the profile and owned data, signs the user out, and a subsequent sign-in with the same identity creates a brand-new profile in `tests/integration/auth/delete-account.test.tsx`
- [X] T073 [P] [US7] Integration test: a failure during deletion leaves the account and data fully intact — no partially-deleted state in `tests/integration/auth/delete-account-failure.test.tsx`

### Implementation for User Story 7

- [X] T074 [US7] Implement a Supabase Edge Function for trusted account deletion in `supabase/functions/delete-account/index.ts`: identifies the caller from their own session/JWT, then uses the service role internally (never shipped to the client) to remove owned application data and the `auth.users` record as a single trusted, all-or-nothing operation (FR-013–FR-017; `research.md` §Account deletion architecture)
- [X] T075 [US7] Implement `deleteAccount()` in `src/services/auth/authRepository.ts` invoking the Edge Function with the current session; clears the local session only on confirmed success (no partial local cleanup on failure) — depends on T074
- [X] T076 [US7] Implement the `useDeleteAccount` hook (confirmation gating with no re-authentication parameter, calls `deleteAccount()`, routes to signed-out on success) in `src/features/auth/useDeleteAccount.ts` — depends on T075
- [X] T077 [US7] Add a delete-account confirmation `Dialog` (shared primitive) and trigger to `src/app/(app)/account/index.tsx`, describing the action as permanent, with no re-authentication step, and Toast feedback on success/failure (FR-014) — i18next keys, no hardcoded strings — depends on T069, T076, T009, T011

**Checkpoint**: All seven user stories independently functional — feature complete.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

- [X] T078 [P] Localization consistency review across all auth-flow keys added in Phases 4–10 in `src/i18n/locales/ar/auth.json` and `src/i18n/locales/en/auth.json` — this is a final review pass, not the first time any screen is localized (Constitution Principle VI)
- [ ] T079 Run all 11 `quickstart.md` validation scenarios end-to-end against a real/staging Supabase project and record results
  - **Blocked 2026-12-08** (not run): everything T042 needs (Scenarios 2, 4 and 5 send real confirmation/reset emails), plus a never-used Google test account (Scenario 1), a second device or emulator signed into the same account (Scenario 7), revoking the app's access in a Google account (Scenario 8), and a disposable account that may be permanently deleted (Scenarios 10–11). Scenarios 3, 6 and 9 could run on the phone today, but T079 is ticked only with all 11 recorded.
- [X] T080 Security review: confirm no service-role key is reachable from the client bundle, and that deployed RLS policies match `contracts/rls-policies.md` exactly, cross-checked against the automated T015 result (Constitution Principle IV)
- [X] T081 [P] RTL/localization pass on all new screens (`welcome`, `sign-in`, `sign-up`, `forgot-password`, `reset-password`, `account/index`) per `specs/localization.md`
- [X] T082 Code-boundary review: confirm no screen or hook calls Supabase directly — only `src/services/auth/authRepository.ts` does (Constitution Principle VIII, `specs/architecture.md`)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately.
- **Design-System Foundation (Phase 2)**: Depends on Setup. Independent of Phase 3 (no shared files) — can run in parallel with it, but BOTH must complete before any User Story phase.
- **Foundational (Phase 3)**: Depends on Setup. Independent of Phase 2 until T023 (Welcome shell), which needs `Button` (T007). BLOCKS all user stories.
- **User Stories (Phase 4–10)**: All depend on Phases 2 AND 3 completion.
  - US1, US2, US3 (all P1) can proceed in parallel (if staffed) or sequentially in that order.
  - US4, US5 (P2) can start once Phases 2–3 are done; US4 also benefits from US3's sign-in screen existing (adds a link to it).
  - US2's reverse-linking test (T034) depends on US1 (T027) also being done.
  - US6, US7 (P3) both touch `src/app/(app)/account/index.tsx` — US7 depends on US6's screen existing (T077 extends T069).
- **Polish (Phase 11)**: Depends on all desired user stories being complete.

### User Story Dependencies

- **US1 (P1)**: No dependency on other stories — first increment.
- **US2 (P1)**: Independent of US1/US3 functionally, but T034 (reverse-linking test) needs US1's `signInWithGoogle` (T027) to exist, and Scenario 4-style forward-linking needs US1 too.
- **US3 (P1)**: No dependency on US1/US2.
- **US4 (P2)**: Adds a link to US3's sign-in screen (T061) — otherwise independent.
- **US5 (P2)**: Builds on the Foundational `useAuth`/routeGuard, independent of US2–US4.
- **US6 (P3)**: Independent; needs Phases 2–3 only.
- **US7 (P3)**: Extends US6's Account/Profile screen (T077 depends on T069).

### Within Each User Story

- Tests are written alongside (not strictly before) implementation in this plan, since this is not a TDD-mandated feature — but all listed tests MUST exist and pass before the story is considered done.
- Design-system primitives (Phase 2) → schemas → forms/screens → route wiring.
- Repository methods before the hooks that call them.
- Deep-link configuration (T024) before any callback-route task (T041, T059) and before either verification task (T042, T060).

### Parallel Opportunities

- All Setup tasks marked [P] can run in parallel.
- All Design-System Foundation tasks marked [P] (T006–T011) can run in parallel once T006 (tokens) exists.
- All Foundational tasks marked [P] (T014→T015, T016, T017) can run in parallel once T013 exists.
- Once Phases 2–3 complete, US1, US3, US5, US6 can be staffed in parallel (US2 touches the same `welcome.tsx`/`schemas.ts`/`authRepository.ts` files as US1/US3, so coordinate; US4/US7 each extend a screen from another story).
- All test tasks marked [P] within a story can run in parallel with each other.

---

## Parallel Example: User Story 1

```bash
# Launch both tests for User Story 1 together:
Task: "Integration test: Google sign-in happy path in tests/integration/auth/google-sign-in.test.tsx"
Task: "Integration test: Google sign-in cancel/deny in tests/integration/auth/google-sign-in-cancel.test.tsx"

# After T027 (signInWithGoogle) lands, these two can run in parallel:
Task: "Add localized error copy for Google sign-in to src/i18n/locales/{en,ar}/auth.json"
Task: "Unit test: profile-bootstrap idempotency in tests/unit/auth/profileBootstrap.test.ts"
```

---

## Implementation Strategy

### First Increment (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Design-System Foundation
3. Complete Phase 3: Foundational (backend, session, deep-link config)
4. Complete Phase 4: User Story 1 (Google sign-in)
5. **STOP and VALIDATE**: Run `quickstart.md` Scenario 1 independently
6. Demo if useful — but this alone is **not** the completed Authentication MVP (see Phase 4's scope note); email/password sign-up/sign-in, password recovery, session lifecycle, Account/Profile, and account deletion are all still required.

### Incremental Delivery

1. Setup + Design-System Foundation + Backend/Session Foundational → Foundation ready
2. Add US1 (Google sign-in) → validate → first increment
3. Add US2 (email/password sign-up + verification, both linking directions) → validate
4. Add US3 (email/password sign-in) → validate — Welcome entry now fully wired (all P1 done)
5. Add US4 (forgot password) → validate
6. Add US5 (session persistence/sign-out) → validate
7. Add US6 (Account/Profile view) → validate
8. Add US7 (account deletion) → validate — **this is when Authentication MVP is actually complete**
9. Phase 11: Polish, full `quickstart.md` run, security/RTL/boundary review

### Parallel Team Strategy

With multiple developers, after Phases 2–3:
- Developer A: US1 → US4 (both touch Google/email flows and the callback route)
- Developer B: US3 → US5 (sign-in + session lifecycle)
- Developer C: US6 → US7 (Account/Profile, sequential since US7 extends US6's screen)
- US2 is best done by whoever owns `authRepository.ts`/`schemas.ts` at the time, to minimize merge conflicts with US1/US3's additions to the same files.

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] label maps each task to its user story for traceability back to `spec.md`.
- `src/services/auth/authRepository.ts` and `src/features/auth/schemas.ts` are shared files touched by multiple stories (US1, US2, US3, US4, US7) — these tasks are intentionally not marked [P] against each other even when they could theoretically run concurrently, to avoid merge conflicts.
- Every screen-building task states its i18next/no-hardcoded-strings requirement inline — localization is not something added retroactively in Phase 11 (T078 is a consistency review, not the first pass).
- Every profile-bootstrap task (T027, T038) states explicitly that `locale`/`theme`/`currency` are omitted on insert so the single set of DB defaults (T013) applies — these values are not duplicated in client code.
- Verify tests actually exercise the behavior described (e.g. the no-leak assertions in T033/T045/T050) before marking a task done.
- Commit after each task or logical group.
- Stop at any checkpoint to validate a story independently via the matching `quickstart.md` scenario.
