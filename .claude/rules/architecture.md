---
paths:
  - "src/**/*.{ts,tsx}"
---

# Architecture

The folder map is in `AGENTS.md` ("Folder structure"). Read it before creating a file.

## Layers

Screen or component → feature hook → repository → local store (SQLite). The authority is constitution
Principle VIII.

- Screens (`src/app/`) and components MUST NOT contain SQL or business rules, or call a repository or
  the store. They use the hooks in `src/features/<name>/`. Types and pure helpers from a service
  (`backupHealth`, `backupErrorKey`) are fine. `src/app/start.tsx` reads the store directly; don't
  copy that.
- Repositories (`src/services/<entity>/`) go through the store API in `src/services/db/localStore.ts`
  and turn its failures into their own error categories, as `transactionsRepository.ts` does.
- Only `src/services/db/db.ts` imports `expo-sqlite`.
- Only `src/services/backup/` talks to Google Drive or the Google sign-in module.
- There is no backend. MUST NOT add Supabase, another hosted database or server sync
  (constitution Principle IX).

## State

- TanStack Query owns reading and saving. Local reads spread `LOCAL_READ`
  (`src/features/transactions/queries.ts`), and local mutations set `networkMode: 'always'`, so nothing
  waits for a connection.
- `LOCAL_READ` data never goes stale by itself. Every write MUST invalidate each list, count and
  balance it can change; `afterTransactionWrite` in `useTransactions.ts` is the model.
- Zustand is for short-lived UI state only, never for records.
- AsyncStorage holds small device preferences and flags, never records.
- Forms that save a record (person, occasion, transaction, import row) use React Hook Form with a Zod
  schema and `zodFormResolver`.

## Code

- TypeScript is `strict`. Import across folders with `@/` (`src/`).
- Format with `.prettierrc.json`: single quotes, semicolons, trailing commas, 100 columns.
- MUST NOT add a dependency without the user's approval.
- Recommended: reuse the helpers in `src/lib/` and `src/hooks/` before writing one.

## Decisions (`specs/decisions.md`)

- An important decision MUST have an ADR there, in the same change. That means one that changes the
  layers, storage, the backup format, what leaves the phone, or how updates reach users; or a package
  that has native code, handles user data, or takes over a core job (navigation, state, forms, icons).
- Small packages, developer tools, version bumps and security pins need no entry. This narrows the line
  in `specs/architecture.md` that sends every dependency there.
- Add a new ADR with the next number. Don't rewrite an old one: only its Status changes, to
  `Superseded by ADR-XXX`.
