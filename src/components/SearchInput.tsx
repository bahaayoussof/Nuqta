import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  TextInput as RNTextInput,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Icon } from './Icon';
import { useCentredLabel } from './opticalCentring';
import {
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useCardShadow,
  useColors,
  useElevationScheme,
  useLanguageTokens,
} from '@/theme/tokens';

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
  /** A filter is in use: the icon is drawn full with a dot on it. */
  filterActive?: boolean;
  /** The field box (the country sheet's fixed 44 height). */
  style?: StyleProp<ViewStyle>;
}

export function SearchInput({
  value,
  onChangeText,
  placeholder,
  clearAccessibilityLabel,
  onFilterPress,
  filterAccessibilityLabel,
  filterActive = false,
  style,
}: SearchInputProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const scheme = useElevationScheme();
  const shadow = useCardShadow();
  const [isFocused, setIsFocused] = useState(false);
  // Tajawal draws high in its line: lower the words to the middle of the field, beside the icon.
  const { typography } = useLanguageTokens();
  const centredInput = useCentredLabel(typography.body.fontSize);
  const centredPlaceholder = useCentredLabel(typography.secondary.fontSize);

  return (
    <View
      style={[
        styles.field,
        {
          backgroundColor: colors.surface,
          borderColor: isFocused
            ? colors.focus
            : scheme === 'light'
              ? colors.borderDefault
              : 'transparent',
          borderWidth: hairlineWidth,
          ...shadow,
        },
        style,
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
            centredInput,
          ]}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
        />
        {!value && placeholder ? (
          <View pointerEvents="none" style={styles.placeholderOverlay}>
            <Text
              numberOfLines={1}
              style={[styles.placeholder, { color: colors.textMuted }, centredPlaceholder]}
            >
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
          <Icon
            name="filter"
            size={icon.size - spacing.space1}
            color={filterActive ? colors.textPrimary : colors.textMuted}
          />
          {filterActive ? (
            <View
              testID="filter-dot"
              style={[
                styles.filterDot,
                { backgroundColor: colors.received, borderColor: colors.surface },
              ]}
            />
          ) : null}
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
  filterDot: {
    position: 'absolute',
    top: -3,
    end: -3,
    width: 9,
    height: 9,
    borderRadius: radius.full,
    borderWidth: 1.5,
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
