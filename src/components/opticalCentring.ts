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

/** Lowers a form hero's title, and the line under it with it, to the middle of the icon beside it. */
export const useCentredHeroTitle = (fontSize: number) =>
  useLowered(fontSize, arabicDrop.heroTitleLift);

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
 * chip's words sit (Zaki, Dec 31). `scales`: the tab's name ignores the phone's font size; the add
 * sheet's rows, lowered as far, follow it.
 */
export const useCentredTabName = (fontSize: number, scales = false) =>
  useLowered(fontSize, arabicDrop.tabNameLift, scales);

/**
 * For the words of a row you choose, beside a flag, an icon or a tick: the body of the letters on
 * the middle, tails and dots left out, so every word sits on one line with the row's digits
 * (measured on Zaki's phone, Dec 31: centring a whole word put "مصر" high because of its tail).
 */
export const useCentredBody = (fontSize: number) => useLowered(fontSize, arabicDrop.bodyLift);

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
