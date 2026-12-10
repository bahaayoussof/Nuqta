# Data Model: Runtime Language Switch (011)

Device-local only. No Supabase table, SQLite store, outbox or sync change.

## 1. AppLanguage (stored)

| Field | Value | Rule |
|---|---|---|
| storage key | `nuqta.language` (AsyncStorage) | Per phone; not on the account, not synced (FR-017). |
| value | `'ar' \| 'en'` | Missing, unreadable or any other value (including the removed `'system'`) → unset (FR-019). |

Lifecycle: unset → on the first launch resolved once from the phone's first preferred language
subtag (`ar` → `'ar'`, `en` → `'en'`, anything else → `'ar'`) and written at once (FR-006) →
written on every pick → never deleted (sign-out and account switches keep it). Once written, the
phone language is never read again (FR-005).

## 2. Applied language

The stored value is the value given to `i18n.changeLanguage`; there is no separate derived
language. Applied at launch (before the first screen) and on every pick, after the write is read
back.

Everything else follows from the resolved language at render time:

| Follows | From |
|---|---|
| Text | i18next resources for that language, no fallback (FR-020, FR-021) |
| Direction | `'ar'` → rtl, `'en'` → ltr (`i18n.dir()`) (FR-007, FR-010) |
| Font / weights | `createStyles` sheet for that language: Tajawal + Arabic weights, or system font + English weights (FR-016) |
| Numbers, dates, currency label, sort | per-language cached `Intl` formatters with `numberingSystem: 'latn'`, collator, `common:currency.*` (FR-012–FR-015) |

## 3. Text resources (existing, rules tightened)

Eight namespaces × two languages (`src/i18n/locales/{ar,en}/*.json`). Rules enforced by the
completeness check (research R7): same key set per namespace, every value non-empty, every key
the code asks for present in both, every runtime-built key's values present in both, no
Arabic-Indic/Persian digits.

New keys (in both languages): `settings:language.ar`, `settings:language.en`.
