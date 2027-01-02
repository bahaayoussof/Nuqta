/**
 * Arabic-aware search folding (research R11): both sides are folded the same way so `احمد`
 * finds `أحمد`, tashkeel/tatweel never block a match, and Arabic-Indic digits match ASCII ones.
 * Lives in `lib` (not `features/persons`) because the store layer maintains the normalized
 * search columns from it — the same folding the client search uses, so a SQL `LIKE` on the
 * stored column matches exactly what the client `.includes()` matched.
 *
 * Changing this folding changes what the stored columns should hold: add a migration that runs
 * `backfillSearchText` (schema.ts), or rows saved before the change stop matching. Staged
 * backups are refolded on every restore or merge already.
 */
export function normalizeForSearch(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
}

/** True when the normalized text contains the normalized query; an empty query matches all. */
export function matchesSearch(text: string, query: string): boolean {
  return normalizeForSearch(text).includes(normalizeForSearch(query));
}

/**
 * Escapes a normalized query for a SQL `LIKE` pattern: `%` and `_` are wildcards in LIKE but
 * literal characters in the client `.includes()`, so they must be escaped (with `ESCAPE '\'`)
 * for the SQL match to mean the same thing. A backslash is escaped first, so a typed `\` also
 * matches literally.
 */
export function escapeLikePattern(normalized: string): string {
  return normalized.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

/** What `foldLabel` takes out: spaces and punctuation. */
export const LABEL_GAPS = /[\s._\-:()/\\*#]+/g;

/** A name or a sheet's header folded for comparing: letter forms, case, spaces and punctuation. */
export function foldLabel(text: string): string {
  return normalizeForSearch(text).replace(LABEL_GAPS, '');
}
