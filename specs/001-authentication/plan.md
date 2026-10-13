# Implementation Plan: Authentication

**Branch**: `001-authentication` | **Date**: 2026-09-15 (revised — scope correction) | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-authentication/spec.md`

**Revision note**: This plan replaces an earlier Google-only draft, then a second draft that
mis-described Supabase's cross-method identity behavior. The approved MVP scope is Welcome/entry +
Google sign-in + email/password sign-up (with required email verification) + email/password
sign-in + forgot-password recovery + persistent session + sign-out + Account/Profile identity
view (view-only, display-name editing deferred to `settings`) + permanent account deletion (see
`spec.md` Scope correction notes, ADR-018). Every FR in the corrected spec is addressed below.

## Summary

Users reach nuqta through a Welcome screen offering two ways in: Google OAuth (via Supabase Auth)
or email/password (sign-up with email, password, password confirmation, display name — account
created in a pending state, confirmed via emailed link before authenticated access; sign-in with
email/password; forgot-password recovery via emailed reset link). Either path resolves to exactly
one `profiles` row per human: Supabase's automatic identity linking merges a Google identity and
an email/password identity that share the same verified email onto a single existing account,
rather than creating a duplicate profile — which is precisely why email verification is required
for the email/password path. Sessions persist across app restarts via Supabase's client session
mechanism, are checked for validity on app open and on backend calls (not real-time push), and
support multiple concurrent devices regardless of which method was used to sign in. A signed-in
user can view their identity (display name, email) on a view-only Account/Profile screen, sign
out, or permanently delete their account and all owned data via in-app confirmation only (no
re-authentication with either method). All data access is scoped to the authenticated user and
enforced by Postgres Row Level Security — the client never holds a privileged credential,
including for account deletion.

## Technical Context

**Language/Version**: TypeScript (strict mode), targeting the current stable Expo SDK / React
Native runtime.

**Primary Dependencies**: Expo, Expo Router, `@supabase/supabase-js` (Auth + Postgres client),
TanStack Query, Zustand (transient UI state only), **React Hook Form + Zod** (email/password
sign-in form, sign-up form, forgot-password request form, set-new-password form — see Forms
below), i18next, AsyncStorage (Supabase session persistence + local preferences), Lucide React
Native (icons), `expo-web-browser` (Google OAuth browser session — ADR-019), `expo-crypto` (secure
random values and SHA-256 for the PKCE flow — ADR-021).

**Storage**: Supabase Postgres — a single `profiles` table for this feature (see
`data-model.md`). Session tokens persisted via Supabase's supported client storage adapter
(AsyncStorage-backed on React Native). Supabase Auth itself holds both Google and email/password
identities — no separate credentials table is built by this app.

**Testing**: Unit tests for profile-bootstrap and session-validity logic, and for the email/
password/display-name Zod validation schemas (pure functions); component/integration tests for the
Welcome screen, sign-in form, sign-up form (including pending/"check your email" state), forgot-
password request and reset-password forms, Google sign-in trigger, the deep-link callback route,
session bootstrap, auth route guards, sign-out, and account-deletion confirmation/failure — per
`specs/testing-strategy.md` and the Testing section below.

**Target Platform**: Android-first (Expo/EAS Build), per `specs/product.md`.

**Project Type**: Mobile app (single Expo Router project — no separate backend service; Supabase is
the backend).

**Performance Goals**: New-user sign-in completes in under 30s via Google (SC-001) or under 90s via
email/password sign-up up to the "check your email" state (SC-002 — the email-confirmation step
itself depends on the user's email provider, not app performance). Session-validity check on app
open must not add a perceptible delay beyond normal app launch.

**Constraints**: No privileged/service-role credential in the client at any point, including
account deletion (FR-017). RLS is the authoritative authorization boundary (FR-012). No real-time
session-revocation listener — checks happen on app open / network call only (FR-008). Multiple
concurrent device sessions must be supported (FR-009). Password rules follow the auth provider's
defaults — no invented complexity rules (FR-018). Password-reset and sign-up-collision responses
must not leak account existence (FR-025, FR-029). Email/password access is gated on email
confirmation (FR-026, FR-030). Cross-method same-verified-email identities must resolve to one
profile, not two (FR-024), relying on Supabase's automatic identity linking rather than custom
merge logic. All user-facing copy (both auth methods, all screens) goes through i18next
(Arabic-first, per Constitution Principle VI).

**Scale/Scope**: One feature covering Welcome/entry, two sign-in/sign-up methods (with email
verification), password recovery, session persistence/sign-out, view-only Account/Profile identity
view, and account deletion. One new table (`profiles`). Personal-ledger scale (no
high-concurrency/throughput concern).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Result |
|---|---|---|
| I. Spec-Driven Development | Spec corrected and re-approved before this plan; plan traces every FR | Pass |
| II. Simplicity/YAGNI | Uses Supabase Auth's built-in session handling and native email/password support; no custom credential store, no custom token/sync engine | Pass |
| III. Domain Correctness First | Not directly applicable (no money logic); profile currency default respects ADR-013 | Pass |
| IV. Security by Default | RLS mandatory on `profiles`; no service-role key in client (deletion routes through a trusted server-side function); password-reset and sign-up-collision responses avoid account enumeration (FR-025, FR-029); email confirmation required before access (FR-026) | Pass |
| V. Shared Design System | Welcome/sign-in/sign-up/forgot-password/reset-password/Account-Profile screens reuse existing component set (Button, TextInput, Dialog) — one shared input family, no one-off components | Pass |
| VI. Arabic/RTL First-Class | All auth-flow copy (both methods, all screens) via i18next; no hardcoded strings | Pass |
| VII. Test Critical Behavior | Profile-bootstrap, session-validity, and validation-schema logic covered by unit tests; all forms and flows by component tests | Pass |
| VIII. Clear Responsibility Boundaries | UI → `useAuth`/`useAccountDeletion`/form hooks → auth repository (wraps `supabase.auth`) → Supabase; React Hook Form owns form state, Zod owns validation | Pass |
| IX. Scope Discipline | No Apple/Facebook/other OAuth providers added; no profile-editing or settings UI added (display-name editing confirmed deferred to `settings`, not built here) | Pass |
| X. Agent Safety and Change Discipline | This plan does not create code, does not commit/push | Pass |

No violations — Complexity Tracking table intentionally omitted (nothing to justify).

**Post-Phase 1 re-check**: `research.md`, `data-model.md`, and `contracts/` introduce no new
dependency beyond what was already approved (React Hook Form + Zod were already in
`specs/architecture.md`'s approved stack; `expo-web-browser` and `expo-crypto` were approved
afterwards, on 2026-10-13, by ADR-019 and ADR-021), no custom sync/credential engine, no custom
account-merge system (relies on Supabase's own automatic identity linking instead), and no
service-role exposure to the client (deletion and any privileged Auth-record removal route through
a trusted server-side function). RLS remains the sole authorization boundary on `profiles`. All ten
principles still Pass.

## Forms (React Hook Form + Zod)

| Form | Fields | Validation |
|---|---|---|
| Sign in (email/password) | email, password | email: well-formed address; password: non-empty (server verifies correctness — client does not re-implement password rules for sign-in, only presence) |
| Create account (sign-up) | email, password, password confirmation, display name | email: well-formed address, not empty; password: meets the auth provider's minimum requirements (length/complexity as configured server-side — not hardcoded client-side beyond what the provider documents); password confirmation: must equal password; display name: non-empty, reasonable max length |
| Forgot password (request) | email | email: well-formed address |
| Reset password (completion) | new password, password confirmation | same password/confirmation rules as sign-up |

No arbitrary password rules are invented beyond the auth provider's configured requirements (FR-018)
— the Zod schema encodes only format-level checks (min length as configured, match-confirmation);
authoritative password acceptance is enforced server-side by Supabase Auth. The sign-up form's
"pending/check your email" state (FR-026/FR-027) is not a separate form — it's a post-submit UI
state on the sign-up screen with a resend action, no additional fields.

## Project Structure

### Documentation (this feature)

```text
specs/001-authentication/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output
├── data-model.md         # Phase 1 output
├── quickstart.md         # Phase 1 output
├── contracts/            # Phase 1 output
│   ├── auth-service.md
│   └── rls-policies.md
└── tasks.md              # Phase 2 output (/speckit-tasks — not created here)
```

### Source Code (repository root)

No source code exists yet (first feature in a greenfield project). Structure follows
`specs/architecture.md` §Proposed source structure, expanded to cover the corrected scope:

```text
src/
├── app/
│   └── (auth)/
│       ├── welcome.tsx            # Welcome/entry: choose Google, sign-in, or create account
│       ├── sign-in.tsx            # Email/password sign-in form
│       ├── sign-up.tsx            # Email/password create-account form + inline "check your email" pending state + resend action
│       ├── forgot-password.tsx    # Request password-reset email (email field only)
│       ├── reset-password.tsx     # Set new password + confirmation; landing screen for the password-recovery deep link
│       └── callback.tsx           # Generic deep-link landing route (see below)
├── app/
│   └── (app)/
│       ├── account/
│       │   └── index.tsx          # Account/Profile: view-only identity, sign out, delete account
│       └── (tabs)/                 # application root tabs (other features mount here later)
├── features/
│   └── auth/
│       ├── useAuth.ts             # session state, sign-in (both methods)/sign-up/sign-out use cases
│       ├── usePasswordReset.ts    # forgot-password request + completion use case
│       ├── useDeleteAccount.ts    # account-deletion use case (confirmation → delete → sign out)
│       ├── schemas.ts             # Zod schemas: sign-in, sign-up, forgot-password, reset-password
│       ├── routeGuard.ts          # signed-out guard / signed-in redirect logic used by (auth) and (app) route groups
│       └── SessionCheckView.tsx   # the one auth-loading / session-check error+retry view both route-group layouts render
├── services/
│   └── auth/
│       └── authRepository.ts      # only module calling supabase.auth.* and the profiles table
├── design-system/                 # existing shared Button/TextInput/Dialog reused, not modified by this feature
├── i18n/
│   └── (auth-related keys added to existing resources: welcome, sign-in, sign-up, forgot-password, reset-password, account,
│        session — `session.checkFailed` (message when the app-open session check cannot be completed) and
│        `session.retry` (its manual retry action), in the `auth` namespace, ar + en)
└── types/
    └── auth.ts                    # Profile/Session domain types
```

**Route/deep-link structure decision**: Password-reset request and completion are modeled as two
separate routes (`forgot-password` for the request form, `reset-password` for the set-new-password
form) rather than one screen with two internal states — this keeps each screen's form/validation
simple and gives the password-recovery deep link one unambiguous landing target
(`reset-password`), which is the simplest structure that keeps deep-link handling clear (per this
correction's instruction). Email-confirmation, by contrast, needs no separate "completion" screen
of its own — confirming is just following a link, not filling a form — so its pending "check your
email" state stays inline on `sign-up.tsx` rather than becoming its own route.

Both Supabase email flows (password recovery and signup email-confirmation) redirect through the
same kind of deep link; `callback.tsx` is the single generic entry point the app registers for
both, and it inspects the returned link/session type: a `recovery` type routes to
`reset-password` (using the recovery session Supabase attaches to the link); a signup-confirmation
type simply completes authentication, and the route guard then sends the user into `(app)` like
any other newly-valid session — no separate "you're confirmed" screen is invented.

**Structure Decision**: Single Expo Router mobile app (no backend service to stand up — Supabase is
the backend). Two route groups: `(auth)` for signed-out screens (welcome, sign-in, sign-up,
forgot-password, reset-password, callback) and `(app)` for signed-in screens (Account/Profile plus
the application's root tabs, which other features will populate). `features/auth` centralizes both
sign-in methods, password recovery, session logic, and the route guard so no other module
reimplements auth/session logic; `services/auth` remains the single Supabase-touching module.
Other features depend only on the session/user-id `features/auth` exposes, not on its internals.
