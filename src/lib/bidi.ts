// Bidirectional text helpers for captions that join parts of mixed direction ("Occasion 2 •
// 20 ديسمبر 2026"). Without isolation the Unicode bidi algorithm lets a Latin part pull the
// neighbouring Arabic date's numbers into its run, so Android draws "20 2026 ديسمبر".

const FSI = String.fromCharCode(0x2068); // first strong isolate: each part keeps its own direction
const PDI = String.fromCharCode(0x2069); // pop directional isolate
const RLM = String.fromCharCode(0x200f);
const LRM = String.fromCharCode(0x200e);

/** One part, laid out on its own: its first strong letter sets its direction. */
export const isolate = (text: string): string => `${FSI}${text}${PDI}`;

/**
 * Joins caption parts with `separator`, each part isolated, in the UI's direction: the leading
 * mark sets the line's direction (isolated parts don't count when Android picks it), so the
 * parts read in UI order whatever language each one is in. Empty parts are dropped.
 */
export function joinIsolated(
  parts: readonly (string | null | undefined | false)[],
  direction: 'rtl' | 'ltr',
  separator = ' • ',
): string {
  const kept = parts.filter((part): part is string => typeof part === 'string' && part !== '');
  if (kept.length === 0) return '';
  return (direction === 'rtl' ? RLM : LRM) + kept.map(isolate).join(separator);
}

// Hebrew, Arabic and their presentation forms; then every other letter this app can meet. Digits,
// punctuation and emoji are in neither: they have no direction of their own.
const RTL_LETTER =
  /[\u05d0-\u05f2\u0620-\u064a\u066e-\u06d3\u06d5\u06ee\u06ef\u06fa-\u08c9\ufb1d-\ufdfb\ufe70-\ufefc]/;
const LTR_LETTER =
  /[A-Za-z\u00aa\u00b5\u00ba\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02b8\u0370-\u058f\u0900-\u1fff\u3040-\ud7ff]/;

/**
 * The direction of a text the user wrote: its first letter's, whatever the app's language is
 * (Zaki, Dec 24: an Arabic note in the English app sat on the left). With no letter in it, the
 * app's own direction.
 */
export function textDirection(text: string, appDirection: 'rtl' | 'ltr'): 'rtl' | 'ltr' {
  for (const char of text) {
    if (RTL_LETTER.test(char)) return 'rtl';
    if (LTR_LETTER.test(char)) return 'ltr';
  }
  return appDirection;
}

/** The text without the direction marks and isolates (accessibility labels, tests). */
export const stripBidi = (text: string): string => text.replace(/[\u200e\u200f\u2066-\u2069]/g, '');
