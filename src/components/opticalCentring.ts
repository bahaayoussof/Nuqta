import { useWindowDimensions, type ViewStyle } from 'react-native';

import { useLanguageTokens } from '@/theme/tokens';

/**
 * How far above the middle of its line a font draws letters and digits, as a share of the font
 * size. Measured on the phone (010 T016): Tajawal 0.16; the system font (English) is centred, 0.
 */
export const textLiftEm = (fontFamily: string | undefined) => (fontFamily === 'Tajawal' ? 0.16 : 0);

/**
 * Lowers a number drawn at `fontSize` to the middle of the circle or box around it. Words need
 * none: their descenders fill the space below.
 */
export function useCentredNumber(fontSize: number): ViewStyle | undefined {
  const { fontFamily } = useLanguageTokens();
  const { fontScale } = useWindowDimensions();
  const lift = textLiftEm(fontFamily);
  return lift === 0 ? undefined : { transform: [{ translateY: fontSize * fontScale * lift }] };
}
