import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput as RNTextInput, StyleSheet, View } from 'react-native';

import {
  elevation,
  fontFamily,
  hairlineWidth,
  icon,
  radius,
  spacing,
  typography,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared SearchInput (DESIGN.md §20, Stitch `persons_list_canonical`): `surface`, radius `md`,
 * subtle elevation, no permanent border — the input family's focus ring only while focused.
 * Search icon at the start (not mirrored); clear action while non-empty. No filter action (DA1).
 */
export interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  clearAccessibilityLabel: string;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  clearAccessibilityLabel,
}: SearchInputProps) {
  const colors = useColors();
  const shadow = elevation.elevation1[useElevationScheme()];
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View
      style={[
        styles.field,
        {
          backgroundColor: colors.surface,
          borderColor: isFocused ? colors.focus : 'transparent',
          borderWidth: hairlineWidth,
          shadowColor: shadow.shadowColor,
          shadowOffset: shadow.shadowOffset,
          shadowOpacity: shadow.shadowOpacity,
          shadowRadius: shadow.shadowRadius,
          elevation: shadow.elevation,
        },
      ]}
    >
      <Search
        size={icon.size - spacing.space1}
        strokeWidth={icon.strokeWidth}
        color={colors.textMuted}
      />
      <RNTextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCorrect={false}
        style={[styles.input, { color: colors.textPrimary }]}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
      />
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
          hitSlop={spacing.space3}
        >
          <X
            size={icon.size - spacing.space1}
            strokeWidth={icon.strokeWidth}
            color={colors.textMuted}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    borderRadius: radius.md,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  input: {
    flex: 1,
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    padding: 0,
  },
});

export default SearchInput;
