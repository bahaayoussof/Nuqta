# Implementation Plan: Profile and Account Screen

**Branch**: `feature/012-profile-screen` | **Date**: 2026-12-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/012-profile-screen/spec.md`, including the Clarifications
and design rulings of 2026-12-10. Design files: `design/profile-dark.jpg`, `design/profile-light.jpg`,
`design/nuqta-wordmark.svg`.

## Summary

Rewrite the Account screen around a wordmark-watermark hero, a static placeholder avatar and one
card of label-over-value rows. Sign out and delete account are pinned in a footer, and the hero
absorbs the spare height. Add three edit routes — name, email and password — built on the
existing `FormScreen`. Four new `authRepository` functions do the server work.

There is no migration, no storage and no new dependency. Two provider settings carry the security
rules: "Secure email change" and "Require current password". They are checked on DEV first.

| Topic | Decision | Research |
|---|---|---|
| Wordmark and gradient | `react-native-svg` (already installed); colours become palette roles | R1, R2 |
| Sizes | From tokens. Only proportions come from the mockups (their pixel scale does not match the tokens). New token: avatar 80 dp. | R3 |
| Layout | `ScrollView` (`flexGrow` 1, hero `flexGrow` 1) plus a pinned footer outside the scroll | R4 |
| Bidirectional text | Email wrapped in LTR isolates; rows aligned with `alignItems: 'flex-start'`; one string per sign-in method | R5 |
| Account details | `getUser()` for email, pending email and identities; syncs `profiles.email` when it changed | R6 |
| Email change | `updateUser({ email })`; links to both addresses; the provider's `/verify` applies the change | R7 |
| Password change | `updateUser({ password, current_password })`, enforced by the provider; the session stays | R8 |
| Name | `profiles.display_name` update, then the session cache and the local store | R9 |
| Offline | Error category to the existing `needsConnection` copy; no NetInfo | R10 |
| Delete action | New `Button` variant `destructive-text`; only two label values change | R12 |

## Technical Context

**Language/Version**: TypeScript ~6.0, React 19.2, React Native 0.86.3, Expo SDK 57 (CNG, Android only)

**Primary Dependencies**: supabase-js 2 (auth-js has `current_password`), TanStack Query 5,
react-hook-form 7 + zod 3, react-native-svg 15.15.4, expo-router 57, i18next 26. **No new
dependencies.**

**Storage**: the existing `profiles` row (RLS `profiles_update_own`) and the per-account local
store's cached profile. No migration, no Supabase Storage, no sync change.

**Testing**: Jest (`jest-expo`) + react-test-renderer; the Supabase client is mocked as in
`tests/integration/auth/*`. Phone pass per [quickstart.md](quickstart.md).

**Target Platform**: Android (OnePlus, Android 15); Arabic RTL and English LTR; dark and light.

**Project Type**: Mobile app (single Expo project, `src/` + `tests/`).

**Performance Goals**: The Account screen opens from the cache with no spinner; account details
load in the background. Edits finish in one request (SC-003 < 15 s, SC-004 < 1 min).

**Constraints**:
- Edits are online-only.
- The profile-email sync writes only the confirmed `user.email`, never `new_email` (R6).
- The two provider settings must be on DEV (Secure email change, Require current password).
- RTL alignment follows bug-035.
- `createStyles` per language (011).
- No hardcoded strings.

**Scale/Scope**:

| Kind | Files |
|---|---|
| Screen rewritten | 1 |
| New routes | 3 |
| New feature files | 3 components + 2 hooks + 1 pure module |
| Design-system changes | 1 new component (`Wordmark`), 1 Button variant, palette roles and an avatar token |
| Repository | 4 functions added |
| Locales | 2 files |
| Docs | 2 (DESIGN.md §36, 001 FR-023 note) |
| Tests | about 8 files |

## Constitution Check

*GATE: checked before Phase 0 and again after Phase 1. Constitution v1.3.0.*

| Principle | Status | How the plan meets it |
|---|---|---|
| I. Spec-Driven | ✅ | Spec, 2 clarifications, scope change and design rulings are recorded. Plan stage only; no code. |
| II. Simplicity / YAGNI | ✅ | No dependency, no migration, no trigger. Reuses `FormScreen`, `TextInput`, `Badge`, `Icon`, `AppHeader`, `Dialog` and the sign-out/delete hooks. Profile email is synced in the app, not by a trigger. |
| III. Domain Correctness | ✅ n/a | No money or transaction logic. |
| IV. Security | ✅ | Name writes go through the existing RLS (`id = auth.uid()`). The provider enforces the current password and the two-address email confirmation, not client code (R7, R8). No privileged key; no new server code. |
| V. Shared Design System | ✅ | `Wordmark` and the `destructive-text` variant go into `src/design-system/`. Hero colours become palette roles; the avatar size becomes a token. Row and hero components are feature-local because they are used on one screen. |
| VI. Arabic/RTL | ✅ | LTR isolation for emails, start-edge alignment per bug-035, one translated string per sign-in method, ar/en keys with the completeness test. |
| VII. Test Critical Behavior | ✅ | Validation schemas, capability rules, error mapping and the edit flows are tested. Delete and sign-out tests are kept. No pixel snapshots. |
| VIII. Boundaries | ✅ | Supabase calls only in `authRepository`; screens call hooks; TanStack owns the queries and mutations; no Zustand. |
| IX. Scope | ✅ | No storage or attachments (photo removed). Profile is not added to sync. No language, theme or currency on the screen. |
| X. Agent Safety | ✅ | Plan only; no Git writes. The three DEV dashboard settings belong to the owner: the agent may read them and record the result, and must never modify them (owner 2026-12-10). |

Post-design re-check (after Phase 1): unchanged, all ✅. The open risks are the R7 and R8 provider
settings. They are gated by the first task (a DEV check). R8's fallback, re-authenticating with
`signInWithPassword`, needs owner approval before use.

## Project Structure

### Documentation (this feature)

```text
specs/012-profile-screen/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R13
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── auth-repository.md
│   └── account-ui.md
├── design/              # profile-dark.jpg, profile-light.jpg, nuqta-wordmark.svg
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
src/
├── app/(app)/(tabs)/settings.tsx   # + OtherAccountData under the sync status (FR-010, same PR as index.tsx)
├── app/(app)/account/
│   ├── index.tsx            # rewritten: hero + card + pinned footer
│   ├── name.tsx             # new
│   ├── email.tsx            # new
│   └── password.tsx         # new
├── design-system/
│   ├── Wordmark.tsx         # new (path from design/nuqta-wordmark.svg)
│   ├── Button.tsx           # + 'destructive-text' variant
│   ├── palette.ts           # + heroStart, heroEnd, wordmark roles
│   └── tokens.ts            # + componentSize.avatar = 80, heroWordmarkOpacity
├── features/account/
│   ├── ProfileHero.tsx      # new
│   ├── ProfileCard.tsx      # new (ProfileField rows)
│   ├── signInMethods.ts     # new, pure: methods, editCapabilities, isolateLtr
│   ├── useAccountDetails.ts # new (query + profile-email sync into the caches)
│   └── useProfileEdits.ts   # new (name, email, password mutations + error keys)
├── features/auth/schemas.ts # displayNameField extracted; email / password change schemas
├── services/auth/authRepository.ts  # + getAccountDetails, updateDisplayName, requestEmailChange, changePassword
└── i18n/locales/{ar,en}/auth.json

tests/
├── unit/account/            # signInMethods, schemas, repository error mapping
└── integration/account/     # screen per method, name/email/password routes; account-profile-view test updated
```

**Delivery (owner 2026-12-10)**: PR 1 = US1, US2, US3, US6 and the Settings move; the email row
has no pencil for anyone and `email.tsx` does not exist. PR 2 = US4 (email change), which adds
`email.tsx`, its strings, and the email-only pencil. **Superseded (owner, 2026-12-11)**: one PR
carries US4 too.

**Structure Decision**: the existing single Expo project. New account code goes in
`src/features/account/`, following the `features/<area>` layout. Shared visuals go in
`src/design-system/`.

## Complexity Tracking

No constitution violations to justify.
