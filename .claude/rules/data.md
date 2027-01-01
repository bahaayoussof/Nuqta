---
paths:
  - "src/services/**/*.ts"
  - "src/types/**/*.ts"
  - "src/lib/{money,balance,search,dates}.ts"
  - "src/features/{transactions,persons,occasions,home,backup,sheetImport,sheetExport}/**/*.{ts,tsx}"
---

# Data, money and backup

## Money

- An amount is a positive whole number of piasters (`amount_minor`). MUST NOT use a float for money.
- The direction, `RECEIVED` or `PAID`, carries the sign. Balance = received − paid.
- A balance is always worked out from the transactions, never stored (`src/lib/balance.ts`).
- Totals are `bigint`. MUST NOT convert one with `Number()` or JSON-serialize it. SQL sums are cast to
  text and read with `BigInt`.
- Read typed amounts with `parseAmount` and show amounts with `formatAmount` (`src/lib/money.ts`).

## Writing records

- Write through the store's `writeChange`, `writeMany` and `remove`, not your own SQL. They stamp
  `updated_at`, fill the search columns and run one at a time; the merge of two phones relies on it.
- A delete is for good and leaves a `deleted_records` row, so an older backup can't bring it back. The
  one exception: a deleted person whose transactions are kept stays hidden, with the name only.
- Pass values as SQL parameters, never inside the SQL text. Search uses `normalizeForSearch` and
  `escapeLikePattern` (`src/lib/search.ts`).

## Changing the schema (`src/services/db/schema.ts`)

- Add a new step at the end of `migrations`. MUST NOT edit, reorder or remove a released step.
- `SCHEMA_VERSION` is also the backup format: an older app refuses a newer backup. Tell the user when
  a change raises it.
- Update `TABLE_COLUMNS` (and `SEARCH_COLUMNS`) with the tables; restore and merge copy by them.
- A migration MUST NOT lose data silently. Rows it can't accept make it throw a `LocalStoreError`.
- Test it from the previous version with real rows (`tests/unit/db/migrations.test.ts`).

## Backup, restore and merge (`src/services/backup/`)

- A downloaded backup MUST be checked (version read from the file, integrity) before it touches the
  live store. Opening the app never changes a store file that is newer or unreadable.
- The merge keeps the whole record with the newest `updated_at`. Merging by field, encrypting backups
  and scheduling them in the background each need their own approved spec.
- Device state (linked account, last backup) stays out of the store file, because a restore replaces
  that file with another phone's.
