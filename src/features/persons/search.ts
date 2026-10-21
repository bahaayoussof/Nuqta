/**
 * Client-side name search over the loaded active list (research R11). Both sides are folded the
 * same way so `احمد` finds `أحمد`, tashkeel/tatweel never block a match, and Arabic-Indic digits
 * match ASCII ones.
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

/** True when the normalized name contains the normalized query; an empty query matches all. */
export function matchesSearch(name: string, query: string): boolean {
  return normalizeForSearch(name).includes(normalizeForSearch(query));
}
