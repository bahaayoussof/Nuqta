/**
 * The rule for names people type: a person's name and the user's own name (the name asked for
 * when starting without an account, and edited on the backup screen).
 *
 * A name is letters (any script, Arabic and English included) with their marks (tashkeel), and
 * may also hold spaces, digits (to tell two people with one name apart: "أحمد 2") and the three
 * marks names really use: `.` (د. أحمد), `-` (Al-Sayed) and `'` / `’` (O'Neil). Anything else
 * (? ! ؛ $ # / ( ) @ % …) is refused, and it needs at least `NAME_MIN_LETTERS` letters (two, so
 * "مي" is a name); the tatweel (ـ) only stretches a letter, so it doesn't count as one.
 *
 * Only what a person types is held to it. A name that is already stored (an older entry, a
 * sheet import, a Google account name) keeps working: editing it unchanged saves as before.
 */
export const NAME_MIN_LETTERS = 2;

/** Characters that show nothing: zero-width spaces and joiners, direction marks, soft hyphen. */
const INVISIBLE = /[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

const ALLOWED = /^[\p{L}\p{M}\p{Nd} .'’-]+$/u;
const LETTER = /\p{L}/gu;
const TATWEEL = /\u0640/g;

/** The name as stored: invisible characters removed, runs of spaces made one, trimmed. */
export function cleanName(text: string): string {
  return text.replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();
}

export type NameProblem = 'required' | 'symbols' | 'tooShort';

/** What is wrong with a cleaned name, or `null` when it follows the rule. */
export function nameProblem(name: string): NameProblem | null {
  if (name === '') return 'required';
  if (!ALLOWED.test(name)) return 'symbols';
  const letters = name.replace(TATWEEL, '').match(LETTER)?.length ?? 0;
  if (letters < NAME_MIN_LETTERS) return 'tooShort';
  return null;
}
