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

/** The text without the direction marks and isolates (accessibility labels, tests). */
export const stripBidi = (text: string): string => text.replace(/[\u200e\u200f\u2066-\u2069]/g, '');
