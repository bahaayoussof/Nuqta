import { useState } from 'react';
import {
  TextInput as RNTextInput,
  StyleSheet,
  Text,
  View,
  type TextInputProps as RNTextInputProps,
} from 'react-native';

import { hairlineWidth, radius, spacing, typography, useColors } from './tokens';

/**
 * Shared TextInput primitive — base of the one shared input family (DESIGN.md §10).
 *
 * Default state has NO permanent visible border (approved resolution, 2026-09-16 — DESIGN.md is
 * authoritative over the Component Showcase's prose, which described MoneyInput/FormSelector as
 * bordered). A border/ring appears only for the focus and error states.
 */
export interface TextInputPrimitiveProps
  extends Pick<
    RNTextInputProps,
    | 'value'
    | 'onChangeText'
    | 'placeholder'
    | 'secureTextEntry'
    | 'keyboardType'
    | 'autoCapitalize'
    | 'autoComplete'
    | 'textContentType'
    | 'onBlur'
    | 'onFocus'
    | 'editable'
    | 'multiline'
  > {
  label: string;
  errorText?: string;
  helperText?: string;
  accessibilityLabel?: string;
}

export function TextInput({
  label,
  errorText,
  helperText,
  accessibilityLabel,
  onFocus,
  onBlur,
  ...rest
}: TextInputPrimitiveProps) {
  const colors = useColors();
  const [isFocused, setIsFocused] = useState(false);
  const hasError = Boolean(errorText);

  const borderColor = hasError ? colors.error : isFocused ? colors.focus : 'transparent';

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceSubtle,
            borderColor,
            borderWidth: hairlineWidth,
          },
        ]}
      >
        <RNTextInput
          {...rest}
          accessibilityLabel={accessibilityLabel ?? label}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { color: colors.textPrimary }]}
          onFocus={(e) => {
            setIsFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setIsFocused(false);
            onBlur?.(e);
          }}
        />
      </View>
      {hasError ? (
        <Text style={[styles.helper, { color: colors.error }]}>{errorText}</Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.space1,
  },
  label: {
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
  field: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  input: {
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    padding: 0,
  },
  helper: {
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
});

export default TextInput;
