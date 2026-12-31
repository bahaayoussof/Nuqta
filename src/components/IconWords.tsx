import type { ReactNode } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import {
  hasDeepTail,
  useCentredBody,
  useCentredLabel,
  useCentredNumber,
  useCentredTabName,
} from './opticalCentring';

export interface IconWordsProps extends TextProps {
  /** Drawn before the words. Leave out where the icon sits outside the words' own box. */
  icon?: ReactNode;
  /** Drawn after them: a chevron, a ✕. */
  end?: ReactNode;
  /** A second line sits under the words, so the two are centred as they are. */
  stacked?: boolean;
  /** Words whose deep tail (ع، ج، م…) already reaches as far below the middle stay put. */
  keepDeepTail?: boolean;
  /**
   * What goes on the middle: the words as a whole, the letter bodies of a choice's name (every
   * word by the same amount), digits, or as far down as the selected tab's name.
   */
  middle?: 'words' | 'body' | 'digits' | 'tab';
}

/**
 * Words beside an icon. Arabic is drawn high in its line, so the words are lowered here, by the
 * size their own style gives them: a screen has nothing to remember (Zaki, Dec 31). It adds no
 * box of its own, so the icon and the words lay out in the row around it.
 */
export function IconWords({
  icon,
  end,
  stacked = false,
  keepDeepTail = false,
  middle = 'words',
  style,
  allowFontScaling,
  children,
  ...text
}: IconWordsProps) {
  // 14 is what React Native draws a text with no size at.
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? 14;
  const asWords = useCentredLabel(fontSize, allowFontScaling !== false);
  const asBody = useCentredBody(fontSize);
  const asDigits = useCentredNumber(fontSize);
  const asTab = useCentredTabName(fontSize, allowFontScaling !== false);
  const lowered = { words: asWords, body: asBody, digits: asDigits, tab: asTab }[middle];
  const stays = stacked || (keepDeepTail && typeof children === 'string' && hasDeepTail(children));
  return (
    <>
      {icon}
      <Text {...text} allowFontScaling={allowFontScaling} style={[style, !stays && lowered]}>
        {children}
      </Text>
      {end}
    </>
  );
}
