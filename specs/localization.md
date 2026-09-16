# Localization

## Principles

- **Arabic-first, RTL-first, English-ready** (Constitution Principle VI). Arabic and RTL are not a
  retrofit — they are the primary design/build target from the start, with English as a fully
  supported second language.
- **i18next** is the translation/localization library.
- **No hardcoded user-facing strings in screens** — all copy goes through i18next resources.

## Locale-aware formatting

- **Numbers** — formatted per active locale (digit shapes, grouping/decimal separators), not
  hardcoded Western formatting.
- **Currency** — formatted per active locale, using the app's locale-formatting utilities rather
  than hand-built string concatenation. Currency display formatting must be swappable/configurable
  without touching business logic — the underlying value stays precision-safe minor units
  regardless of how it's displayed (see `specs/data-model.md`); no format-specific hardcoding
  should leak into domain/money logic.
- **Dates** — formatted per active locale (calendar conventions, ordering) via locale-aware date
  utilities, not fixed format strings.

## RTL/LTR layout

- Layout must correctly mirror between RTL (Arabic) and LTR (English) — using logical
  start/end-based layout properties rather than hardcoded left/right where the framework supports
  it.
- **Semantic icon mirroring** — icons that convey direction/order (e.g. back/forward chevrons)
  should mirror with writing direction; icons with no directional meaning (e.g. a trash icon)
  should not.

## Tone

- Arabic copy should be natural, simple, and conversational — not overly formal or
  accounting-jargon-heavy. This matches the product character (`specs/product.md`): a calm personal
  ledger, not banking software.

## Cross-language consistency

- Financial meaning must remain identical across languages. Per `specs/domain-model.md`, the
  balance formula is authoritative; Arabic or English wording describing a balance (owed/owing/
  settled etc.) must express the same sign and magnitude consistently, regardless of language or
  whether shown in a list or detail view.
