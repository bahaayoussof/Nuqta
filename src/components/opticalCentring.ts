import { useWindowDimensions, type ViewStyle } from 'react-native';

import { useLanguageTokens } from '@/theme/tokens';

/**
 * How far above the middle of its line a font draws letters and digits, as a share of the font
 * size. Measured on the phone (010 T016): Tajawal 0.16; the system font (English) is centred, 0.
 */
export const textLiftEm = (fontFamily: string | undefined) => (fontFamily === 'Tajawal' ? 0.16 : 0);

/** Lowers text drawn at `fontSize` by a share of its font's lift; none for a centred font. */
function useLowered(fontSize: number, share: number, scales = true): ViewStyle | undefined {
  const { fontFamily } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  const lift = textLiftEm(fontFamily) * share;
  if (lift === 0) return undefined;
  return { transform: [{ translateY: fontSize * (scales ? fontScale : 1) * lift }] };
}

/** Lowers a number drawn at `fontSize` to the middle of the circle or box around it. */
export const useCentredNumber = (fontSize: number) => useLowered(fontSize, 1);

/**
 * For a small button's own words, with nothing beside them: "زامن" and "فعّل" sat a dp or more above
 * the middle, "ادمج الاتنين" and "حاول تاني", whose tails reach lower, in it. This share leaves each
 * within a dp of the middle, measured by its drawn letters (Zaki, Dec 26).
 */
export const useCentredButtonWords = (fontSize: number) => useLowered(fontSize, 0.375);

/**
 * The same for the words in a chip, a badge or a segment, "الكل (9)" (Zaki, Dec 24). Three quarters
 * of the way: the letters and digits then sit as little above the middle as the tails (ع، ك، the
 * brackets) reach below it. Also for the words right beside an icon, in a button and on About.
 * `scales`: false for text that ignores the phone's font size.
 */
export const useCentredLabel = (fontSize: number, scales?: boolean) =>
  useLowered(fontSize, 0.75, scales);
