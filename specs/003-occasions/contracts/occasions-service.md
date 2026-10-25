# Contract: occasions repository and feature hooks

Layering (Constitution VIII): screens → `src/features/occasions/*` hooks → 
`src/services/occasions/occasionsRepository.ts` → Supabase. TanStack Query owns all occasions data;
no Zustand. Research R9, R11, R12.

## Repository (`src/services/occasions/occasionsRepository.ts`)

The only module that queries `public.occasions`. Never sends `user_id`; never sends `archived_at`
except in `archiveOccasion`. Columns:
`id, title, type, occasion_date, notes, archived_at, created_at, updated_at`.

| Function | Query | Returns | Errors |
|---|---|---|---|
| `listActiveOccasions()` | `archived_at is null`, order `occasion_date desc nulls last`, `created_at desc` | `Occasion[]` | `network`, `server_error` |
| `getOccasion(id)` | by id, active **or archived**, `.single()` | `Occasion` | `not_found` (missing / other user's), `network`, `server_error` |
| `createOccasion(input)` | insert `{title, type, occasion_date, notes}` → select single | `Occasion` | `network`, `server_error` (incl. check/RLS rejection) |
| `updateOccasion(id, input)` | update same columns where id and `archived_at is null` → select single | `Occasion` | `not_found` (archived / missing / other user's), `network`, `server_error` |
| `archiveOccasion(id)` | update `archived_at = now (client ISO)` where id and `archived_at is null` → `select('id')` | `void` | `not_found` (0 rows), `network`, `server_error` |

No delete, no restore, no list of archived occasions (FR-022a).

### Errors

`OccasionsRepositoryError` with closed `category`: `'network' | 'not_found' | 'server_error'`.
Classification: PostgREST `status === 0` → `network`; `code === 'PGRST116'` → `not_found`; anything
else → `server_error`. Messages are never shown raw; hooks map categories to i18n keys.

## Hooks (`src/features/occasions/useOccasions.ts`)

| Export | Purpose |
|---|---|
| `occasionsKeys` | `all ['occasions']`, `list ['occasions','list']`, `detail(id) ['occasions','detail',id]` |
| `occasionsMutationKeys` | `save ['occasions','save']`, `archive ['occasions','archive']` (toast detection) |
| `occasionTransactionCount(id)` | `0` — ponytail seam until Transactions (R8) |
| `useOccasions()` | `{ occasions, loading, error, retry }`; list query `retry: false`; manual retry |
| `useOccasion(id)` | `{ occasion, transactionCount, loading, error, retry }` |
| `useSaveOccasion(id?)` | `{ save(input), saving, errorKey }`; create or update; `guardedMutate` (no double submit); success → invalidate `['occasions']`, `router.back()` |
| `useArchiveOccasion(id)` | `{ archive(), archiving, errorKey, reset }`; success → invalidate, `router.dismissTo('/occasions')` |
| `occasionsErrorKey(error)` | `network` → `errors.network`; `not_found` → `errors.notFound`; else `errors.generic` |

Reused unchanged: `guardedMutate` (`features/persons/usePersons.ts`), `useMutationToast`
(`features/persons/useMutationToast.ts`), `matchesSearch` (`features/persons/search.ts`),
`zodFormResolver` (`features/auth/schemas.ts`), `useTimedFlag`/`TOAST_MS` (`lib/useTimedFlag.ts`).

## Pure helpers

| Module | Function | Contract |
|---|---|---|
| `features/occasions/search.ts` | `filterOccasions(items, query)` | title `matchesSearch`; empty query → all |
| `features/occasions/schemas.ts` | `occasionSchema`, `occasionFormOptions` | `data-model.md` §Validation |
| `lib/dates.ts` | `formatCalendarDate(iso, lang)` | `'2025-07-12'` → `12 يوليو 2025` / `12 July 2025`, Latin digits, no TZ shift |
| `lib/dates.ts` | `todayIso()` | local calendar day as `YYYY-MM-DD` |
| `lib/dates.ts` | `monthGrid(year, month, weekStart)` | weeks × 7 cells of `YYYY-MM-DD` or `null` padding |
| `types/occasions.ts` | `OCCASION_TYPES` | the six keys in display order (R3) |
| `features/occasions/occasionTypes.ts` | `occasionTypeIcon[type]` | Lucide icon per key (R3); design-system components receive the icon as a prop and never import feature code |

## Cache rules

Every occasions mutation invalidates `['occasions']` (list + all details) — FR-017 "reflected
everywhere without manual refresh". Persons keys are never touched.
