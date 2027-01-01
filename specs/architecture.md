# Architecture

> **Partly out of date.** Constitution 2.0.0 removed Supabase, sign-in and server sync (ADR-029).
> Out of date below: Supabase, PostgreSQL, Auth, OAuth and RLS in the stack; `expo-web-browser`; the
> per-account keys and stores; every "sync layer" and "Supabase" line under Dependency direction and
> Rules; and the proposed source structure (`design-system/` is now `components/` and `theme/`).
> Today: UI → feature hooks → repositories → the SQLite database on the phone, and only
> `services/backup/` talks to Google. The folder map is in `AGENTS.md`.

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
- AsyncStorage — local preferences, plus exactly three narrowly scoped device-state keys of the
  offline-first feature: `nuqta.pendingStoreRemoval` (crash-recovery marker for an in-progress
  removal of an account's local data, ADR-022), `nuqta.lockedStores` (accounts whose local data is
  **inactive** — not the current local account; entries `{ userId, inactiveSince }` — to show the
  generic Welcome notice, to label and remove inactive data, and to find stores whose deletion is
  still being confirmed, ADR-022/025/026) and `nuqta.activeLocalAccount` (the current local
  account, opened without needing a valid session, ADR-026). `nuqta.lockedStores` never covers the
  current local account — an expired session or uncertain account status never moves it there.
  The keys hold user ids (and that one timestamp) only — never record data, payloads, or tokens —
  and no user id is ever rendered. Any other use needs a new ADR. (The Supabase client's own
  session storage is unchanged.) Store discovery when these keys are lost (IR-1): `expo-file-system`
  selected at planning level (ADR-026 final planning decisions) — not a project dependency until
  its gated task (004 T068) is approved and its compatibility verified.
- Solar Icons (`@solar-icons/react-native`, ADR-031)
- typed design tokens
- React Native StyleSheet
- EAS Build
- `expo-web-browser` — Google OAuth browser session only (ADR-019)
- Jest with `jest-expo` — test runner, development only (ADR-020)
- `expo-crypto` — secure random values and SHA-256 for the PKCE sign-in flow only; a partial
  adapter, not a general WebCrypto implementation (ADR-021)
- `expo-sqlite` — the per-account local store of offline-first entities only (ADR-022, ADR-023)

No other frameworks/libraries are assumed approved. New dependencies go through `specs/decisions.md`.

## Dependency direction

```text
UI
 → feature hooks / use cases
 → repository layer
 → local store (offline-first entities)      sync layer → Supabase
   or Supabase (other calls)
```

### Layer responsibilities

- **UI (screens/components)** — presentation only. Reads state from hooks, renders, dispatches
  user intent. Does not talk to Supabase directly, does not contain business logic.
- **Feature hooks / use cases** — the feature's domain logic and orchestration: what a "record
  transaction" or "compute person balance" operation means, expressed independent of any specific
  screen. Composes TanStack Query hooks, Zod validation, and repository calls.
- **Repository / API layer** — the only feature layer that reads/writes data: the local store for
  offline-first entities, Supabase for the rest; only the synchronization and authentication
  layers talk to Supabase for offline-first entities (queries, mutations, RLS-aware calls).
  Translates between Supabase rows and domain types.
- **Supabase** — Postgres + Auth + RLS. The authoritative data store and authorization boundary.

## Rules

- No database logic in screens.
- No business logic in presentational components.
- UI should not depend directly on Supabase details when a feature boundary/repository is
  appropriate — screens talk to hooks/use cases, not to Supabase clients.
- TanStack Query owns the query/mutation lifecycle (fetching, caching, invalidation), whether the
  source is the local store or Supabase.
- Zustand must not duplicate remote data — it holds transient UI/client state only (e.g. active
  tab, sheet open/closed, in-progress form step not yet submitted).
- React Hook Form owns form state where applicable.
- Zod owns input/domain validation where appropriate, and its schemas are the shared contract
  between forms, feature hooks, and (conceptually) the data layer.
- Local store (ADR-027): Local schema version is detected from files before open; removal is file-level.
- Synced entities (ADR-028): persons, occasions, transactions (specs 005, 006). Cross-record rule: transaction
  changes wait for their referenced person/occasion to be confirmed (no other cross-record
  ordering).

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
