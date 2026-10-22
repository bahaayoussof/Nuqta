# Contract: Persons repository and feature hooks

Layering per Constitution VIII: screens → `src/features/persons` hooks → 
`src/services/persons/personsRepository.ts` → Supabase. Only the repository imports the Supabase
client (the existing `src/services/auth/supabaseClient.ts`, reused, not changed).

## Repository — `src/services/persons/personsRepository.ts`

All functions run as the signed-in user; ownership comes from RLS, never from a client-supplied
`user_id`.

| Function | Behavior | Result |
|---|---|---|
| `listActivePersons()` | select own rows where `archived_at is null` | `Person[]` (unsorted; ordering is UI-language dependent, done in the hook) |
| `getPerson(id)` | select own row by id, active or archived | `Person`; `not_found` if no row |
| `createPerson(input: PersonInput)` | insert `{ name, phone, relationship, notes }`, return the row | `Person` |
| `updatePerson(id, input: PersonInput)` | update `{ name, phone, relationship, notes }` where id and `archived_at is null`, return the row | `Person`; `not_found` if 0 rows (archived or not visible) |

Selected columns: `id, name, phone, relationship, notes, archived_at, created_at, updated_at`.
Until `0005` is applied to a project, every call there fails (`server_error`: unknown column) —
the app and migration ship together.
| `archivePerson(id)` | update `archived_at` to the current timestamp (client ISO time; only null vs non-null is meaningful) where id and `archived_at is null` | `void`; `not_found` if 0 rows |

There is no delete function (ADR-012) and no restore function (spec Q3).

### Errors

`PersonsRepositoryError` with a closed `category` set:

| Category | When |
|---|---|
| `network` | request did not reach the server (no connection, timeout; HTTP status 0) |
| `not_found` | target row absent, archived, or another user's (0 rows / PostgREST `PGRST116`) |
| `server_error` | anything else (5xx, constraint or RLS rejection, unexpected response) |

Session expiry is not handled here: the Supabase client refreshes tokens itself, and an
unrecoverable session is handled by the existing Authentication session check on next app open or
call (`001-authentication/contracts/auth-service.md`).

## Feature hooks — `src/features/persons/`

| Hook / function | Purpose |
|---|---|
| `usePersons()` | Query `['persons','list']` → active persons sorted by active language (`localeCompare`), each item carrying `{ balanceMinor, status }` from `deriveBalance(personTransactions(id))` for its `PersonRow`. Exposes `{ persons, loading, error, retry }`. Search and balance filter are applied by the screen with `filterPersons` (pure). |
| `filterPersons(items, query, filter)` / `countByStatus(items)` | Pure list filter and chip counts (data-model.md §List filter, research R11). |
| `callPerson(phone)` | `Linking.openURL('tel:' + phone)`; resolves `false` when the dialer cannot open (research R19). Lives in `src/features/persons/`, not the repository (no Supabase). |
| `usePerson(id)` | Query `['persons','detail',id]` → `Person`, plus `{ balanceMinor, status }` from `deriveBalance(personTransactions(id))` and `transactions` (the same list, for the history section). |
| `useSavePerson(id?)` | Mutation: create when no `id`, otherwise update. On success invalidate `['persons']`, show success Toast, navigate back. On error keep form values; map category → error key. |
| `useArchivePerson(id)` | Mutation: archive. On success invalidate `['persons']`, navigate to list, success Toast. |
| `personTransactions(personId)` | The only transaction source (research R7). Returns `[]` in this feature; replaced by the Transactions feature. |
| `matchesSearch(text, query)` / `normalizeForSearch(text)` | Pure search helpers (research R11); used for name and relationship. |
| `personSchema` | Zod schema (data-model.md §Validation), shared by form and mutation. |

### Error → message key

| Category | Key (namespace `persons`) | Where shown |
|---|---|---|
| `network` | `errors.network` | list error state / form inline error / dialog |
| `server_error` | `errors.generic` | same |
| `not_found` | `errors.notFound` | message then navigate to list |

## Pure libs

| Module | Export | Contract |
|---|---|---|
| `src/lib/balance.ts` | `deriveBalance(items)` | data-model.md §Derived balance |
| `src/lib/money.ts` | `formatAmount(amountMinor, language)` | research R9: absolute value, Latin digits, grouping, 0–2 fraction digits, integer input only |
