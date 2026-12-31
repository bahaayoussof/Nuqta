import { useWindowDimensions, type ViewStyle } from 'react-native';

import { arabicDrop, useLanguageTokens } from '@/theme/tokens';

/**
 * How far above the middle of its line a font draws letters and digits, as a share of the font
 * size. Measured on the phone (010 T016); the system font (English) is centred, 0.
 */
export const textLiftEm = (fontFamily: string | undefined) =>
  fontFamily === 'Tajawal' ? arabicDrop.tajawalLiftEm : 0;

/** Lowers text drawn at `fontSize` by a share of its font's lift; none for a centred font. */
function useLowered(fontSize: number, share: number, scales = true): ViewStyle | undefined {
  const { fontFamily } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  const lift = textLiftEm(fontFamily) * share;
  if (lift === 0) return undefined;
  return { transform: [{ translateY: fontSize * (scales ? fontScale : 1) * lift }] };
}

/** Lowers a number drawn at `fontSize` to the middle of the circle or box around it. */
export const useCentredNumber = (fontSize: number) => useLowered(fontSize, arabicDrop.numberLift);

/**
 * For a button's own words, with nothing beside them: "زامن" and "فعّل" sat a dp or more above
 * the middle, "ادمج الاتنين" and "حاول تاني", whose tails reach lower, in it. This share leaves each
 * within a dp of the middle, measured by its drawn letters (Zaki, Dec 26).
 */
export const useCentredButtonWords = (fontSize: number) =>
  useLowered(fontSize, arabicDrop.buttonWordsLift);

/**
 * The same for the words in a chip, a badge or a segment, "الكل (9)" (Zaki, Dec 24). Three quarters
 * of the way: the letters and digits then sit as little above the middle as the tails (ع، ك، the
 * brackets) reach below it. Also for the words right beside an icon, in a button and on About.
 * `scales`: false for text that ignores the phone's font size.
 */
export const useCentredLabel = (fontSize: number, scales?: boolean) =>
  useLowered(fontSize, arabicDrop.labelLift, scales);

/**
 * For the selected tab's name: the body of its letters on the icon's middle, a dp under where a
 * chip's words sit (Zaki, Dec 31). It ignores the phone's font size, as the name does.
 */
export const useCentredTabName = (fontSize: number) =>
  useLowered(fontSize, arabicDrop.tabNameLift, false);

// Where Tajawal draws each letter, in thousandths of the font size from the baseline, read from
// the font file: the top, the bottom inside a word, and the bottom at a word's end.
const INK = new Map<string, readonly [number, number, number]>(
  (
    [
      ['ء', 406, -54, -54],
      ['آ', 773, 0, 0],
      ['أ', 800, 0, 0],
      ['ؤ', 702, -190, -190],
      ['إ', 645, -236, -236],
      ['ئ', 703, 0, -190],
      ['اطظك', 645, 0, 0],
      ['ب', 428, -187, -187],
      ['ة', 647, 0, 0],
      ['تفچگ', 640, 0, 0],
      ['ثڤ', 740, 0, 0],
      ['ج', 440, -187, -375],
      ['ح', 440, 0, -375],
      ['خغ', 642, 0, -375],
      ['د', 439, 0, 0],
      ['ذ', 642, 0, 0],
      ['ر', 428, -191, -191],
      ['ز', 642, -191, -191],
      ['س', 428, 0, -190],
      ['ش', 705, 0, -190],
      ['ص', 440, 0, -190],
      ['ض', 642, 0, -190],
      ['ع', 440, 0, -375],
      ['ق', 640, 0, -190],
      ['ل', 645, 0, -190],
      ['م', 440, -20, -315],
      ['ن', 642, 0, -190],
      ['ه', 473, 0, 0],
      ['و', 440, -190, -190],
      ['ي', 428, -187, -355],
      ['ى', 428, 0, -190],
      ['پ', 428, -284, -284],
      ['+', 454, 0, 0],
      ['()', 645, -140, -140],
    ] as const
  ).flatMap(([letters, ...ink]) => [...letters].map((letter) => [letter, ink] as const)),
);
// Anything else that is drawn: a digit, a Latin capital.
const OTHER_INK = [645, -12, -12] as const;
// Spaces, harakat and direction marks draw nothing that moves the middle.
const NO_INK = /[\s\u064B-\u065F\u200C-\u200F\u2066-\u2069-]/g;
const ARABIC_LETTER = /[\u0621-\u064Aپچڤگ]/;
// Letters that don't join the one after them.
const ENDS_A_JOIN = /[ءآأؤإاةدذرزو]/;

/**
 * How far above the middle of its line the drawn shape of `words` has its own middle, as a share
 * of the font size: half way between its highest and lowest point. "مصر" is nearly on it, "+20"
 * and "أرمينيا" well above.
 */
export function inkMiddleEm(words: string): number {
  const letters = [...words.replace(/[\u064B-\u065F]/g, '')];
  let top = -Infinity;
  let bottom = Infinity;
  letters.forEach((letter, i) => {
    if (letter.replace(NO_INK, '') === '') return;
    const [high, inside, atEnd] = INK.get(letter) ?? OTHER_INK;
    const ends = !ARABIC_LETTER.test(letters[i + 1] ?? '');
    // A last ي or ى joined to the letter before it is drawn without its head.
    const before = letters[i - 1] ?? '';
    const headless =
      ends && 'يى'.includes(letter) && ARABIC_LETTER.test(before) && !ENDS_A_JOIN.test(before);
    top = Math.max(top, headless ? 226 : high);
    bottom = Math.min(bottom, ends ? atEnd : inside);
  });
  if (top === -Infinity) return 0;
  return (top + bottom) / 2000 - arabicDrop.tajawalLineMiddleEm;
}

/**
 * Puts the drawn shape of one line of words on the middle of its line, whatever its letters, so
 * that it shares a middle with a flag, an icon and a highlight behind it (Zaki, Dec 31). Moves
 * nothing in English: the system font is centred.
 */
export function useInkCentred(fontSize: number) {
  const { fontFamily } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  return (words: string): ViewStyle | undefined =>
    fontFamily === 'Tajawal'
      ? { transform: [{ translateY: fontSize * fontScale * inkMiddleEm(words) }] }
      : undefined;
}

// ج ح خ ع غ م ي at a word's end or alone, and پ: they drop far below the line in Tajawal.
const DEEP_TAIL = /[جحخعغمي](?![\u0622-\u064A])|پ/;
/** Whether any letter of `words` drops that far; harakat don't join or part letters. */
export const hasDeepTail = (words: string) => DEEP_TAIL.test(words.replace(/[\u064B-\u065F]/g, ''));

/**
 * For one line of words beside something: a title, a choice, a button (Zaki's tester, Dec 31).
 * Words with a deep tail already have as much below the middle as above it, so lowering them put
 * them 6 px under the icon; they stay. The others come down as far as in a chip.
 */
export function useCentredWords(fontSize: number) {
  const lowered = useCentredLabel(fontSize);
  return (words: string) => (hasDeepTail(words) ? undefined : lowered);
}
