# Architecture

## Approved stack

- React Native
- Expo
- TypeScript
- Expo Router
- Supabase
- PostgreSQL
- Supabase Auth
- Google OAuth
- Row Level Security (RLS)
- TanStack Query
- React Hook Form
- Zod
- Zustand — transient UI/client state only
- i18next
- AsyncStorage — local preferences only
- Lucide React Native
- typed design tokens
- React Native StyleSheet
- EAS Build
- `expo-web-browser` — Google OAuth browser session only (ADR-019)
- Jest with `jest-expo` — test runner, development only (ADR-020)
- `expo-crypto` — secure random values and SHA-256 for the PKCE sign-in flow only; a partial
  adapter, not a general WebCrypto implementation (ADR-021)

No other frameworks/libraries are assumed approved. New dependencies go through `specs/decisions.md`.

## Dependency direction

```
UI
 → feature hooks / use cases
 → repository / API layer
 → Supabase
```

### Layer responsibilities

- **UI (screens/components)** — presentation only. Reads state from hooks, renders, dispatches
  user intent. Does not talk to Supabase directly, does not contain business logic.
- **Feature hooks / use cases** — the feature's domain logic and orchestration: what a "record
  transaction" or "compute person balance" operation means, expressed independent of any specific
  screen. Composes TanStack Query hooks, Zod validation, and repository calls.
- **Repository / API layer** — the only layer that talks to Supabase (queries, mutations, RLS-aware
  calls). Translates between Supabase rows and domain types.
- **Supabase** — Postgres + Auth + RLS. The authoritative data store and authorization boundary.

## Rules

- No database logic in screens.
- No business logic in presentational components.
- UI should not depend directly on Supabase details when a feature boundary/repository is
  appropriate — screens talk to hooks/use cases, not to Supabase clients.
- TanStack Query owns remote state (fetching, caching, invalidation, mutation lifecycle).
- Zustand must not duplicate remote data — it holds transient UI/client state only (e.g. active
  tab, sheet open/closed, in-progress form step not yet submitted).
- React Hook Form owns form state where applicable.
- Zod owns input/domain validation where appropriate, and its schemas are the shared contract
  between forms, feature hooks, and (conceptually) the data layer.

## Proposed source structure

```
src/
├── app/            # Expo Router routes/screens
├── design-system/  # shared tokens + components (see specs/design-system.md)
├── features/       # feature-oriented modules (hooks/use-cases per feature)
├── services/       # repository/API layer (Supabase access)
├── hooks/          # cross-cutting generic hooks
├── lib/            # framework-agnostic helpers (money math, formatting, etc.)
├── i18n/           # i18next setup + translation resources
└── types/          # shared TypeScript types
```

This is a proposal for when implementation begins — no files under `src/` exist yet. Structure may
be refined per-feature during `/speckit-plan`, but must stay consistent with the layering above.

## Explicitly avoided

- Full Clean Architecture / hexagonal layering with many indirection layers — overengineering for
  this project's size (Constitution Principle II, Simplicity/YAGNI).
- No implementation files are created by this document — architecture.md is a design document
  only.
