import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, TextInput as RNTextInput, Text, View } from 'react-native';

import { Icon } from './Icon';
import {
  createStyles,
  elevation,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from './tokens';

/**
 * Shared SearchInput (DESIGN.md §20, Stitch `persons_list_canonical`): `surface`, radius `md`,
 * subtle elevation, no permanent border — the input family's focus ring only while focused.
 * Search icon at the start (not mirrored); clear action while non-empty; optional filter action
 * (export `tune`) at the end that opens the screen's filter sheet (DA1, 2026-10-21).
 */
export interface SearchInputProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  clearAccessibilityLabel: string;
  onFilterPress?: () => void;
  filterAccessibilityLabel?: string;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  clearAccessibilityLabel,
  onFilterPress,
  filterAccessibilityLabel,
}: SearchInputProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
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
      <Icon name="search" size={icon.size - spacing.space1} color={colors.textMuted} />
      <View style={styles.inputWrapper}>
        <RNTextInput
          value={value}
          onChangeText={onChangeText}
          accessibilityLabel={placeholder}
          returnKeyType="search"
          autoCorrect={false}
          // Start-edge aligned: Android otherwise aligns by the query's first strong character.
          style={[
            styles.input,
            { color: colors.textPrimary, textAlign: i18n.dir() === 'rtl' ? 'right' : 'left' },
          ]}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        {!value && placeholder ? (
          <View pointerEvents="none" style={styles.placeholderOverlay}>
            <Text numberOfLines={1} style={[styles.placeholder, { color: colors.textMuted }]}>
              {placeholder}
            </Text>
          </View>
        ) : null}
      </View>
      {value ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityRole="button"
          accessibilityLabel={clearAccessibilityLabel}
          hitSlop={spacing.space3}
        >
          <Icon name="close" size={icon.size - spacing.space1} color={colors.textMuted} />
        </Pressable>
      ) : null}
      {onFilterPress ? (
        <Pressable
          onPress={onFilterPress}
          accessibilityRole="button"
          accessibilityLabel={filterAccessibilityLabel}
          hitSlop={spacing.space3}
        >
          <Icon name="filter" size={icon.size - spacing.space1} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles((t) => ({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    borderRadius: radius.md,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  inputWrapper: {
    flex: 1,
    position: 'relative',
  },
  input: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    padding: 0,
  },
  placeholderOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  placeholder: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));

export default SearchInput;
