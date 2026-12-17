import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, useCardShadow, useColors } from './tokens';

/**
 * The card surface (DESIGN.md §6): `surface` background, card shadow, large corners, content
 * clipped to them; no border, no padding. `FormGroup` is this card with dividers between its
 * rows; every `BottomSheet` body sits in one.
 */
export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const shadow = useCardShadow();
  return (
    <View style={[styles.surface, { backgroundColor: colors.surface, ...shadow }, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
});
