import type { LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  TextInput as RNTextInput,
  StyleSheet,
  Text,
  View,
  type TextInputProps as RNTextInputProps,
} from 'react-native';

import { fontFamily, hairlineWidth, icon, radius, spacing, typography, useColors } from './tokens';

/**
 * Shared TextInput primitive — base of the one shared input family (DESIGN.md §10).
 *
 * Default state has NO permanent visible border (approved resolution, 2026-09-16 — DESIGN.md is
 * authoritative over the Component Showcase's prose, which described MoneyInput/FormSelector as
 * bordered). A border/ring appears only for the focus and error states.
 *
 * `presentation="grouped"` is the DESIGN.md §10 grouped form surface row (Stitch
 * `add_edit_person`): caption label above, optional leading icon, no own surface — the parent
 * `FormGroup` provides it. `ltrDigits` keeps a phone number's digit order left-to-right while the
 * field stays aligned to the screen's start edge. A grouped `multiline` field is the notes variant
 * (icon on the first line, two lines minimum, regular weight). All are opt-in; the default
 * rendering is unchanged.
 */
export type TextInputPresentation = 'default' | 'grouped';

export interface TextInputPrimitiveProps extends Pick<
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
  presentation?: TextInputPresentation;
  /** Non-directional Lucide icon at the start of the value line (grouped presentation). */
  leadingIcon?: LucideIcon;
  ltrDigits?: boolean;
}

export function TextInput({
  label,
  errorText,
  helperText,
  accessibilityLabel,
  onFocus,
  onBlur,
  presentation = 'default',
  leadingIcon: LeadingIcon,
  ltrDigits = false,
  ...rest
}: TextInputPrimitiveProps) {
  const colors = useColors();
  const { i18n } = useTranslation();
  const [isFocused, setIsFocused] = useState(false);
  const hasError = Boolean(errorText);

  const borderColor = hasError ? colors.error : isFocused ? colors.focus : 'transparent';

  const input = (
    <RNTextInput
      {...rest}
      accessibilityLabel={accessibilityLabel ?? label}
      placeholderTextColor={colors.textMuted}
      style={[
        styles.input,
        { color: colors.textPrimary },
        presentation === 'grouped' && !rest.multiline && styles.groupedInput,
        presentation === 'grouped' && rest.multiline && styles.groupedMultiline,
        // Pin the value to the screen's start edge: Android aligns by the value's first strong
        // character, so a Latin name in an RTL grouped row would jump to the far edge. With
        // `ltrDigits` the paragraph is LTR so a leading `+` stays before the digits.
        (presentation === 'grouped' || ltrDigits) && {
          textAlign: i18n.dir() === 'rtl' ? 'right' : 'left',
        },
      ]}
      onFocus={(e) => {
        setIsFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setIsFocused(false);
        onBlur?.(e);
      }}
    />
  );

  if (presentation === 'grouped') {
    return (
      <View style={[styles.groupedRow, { borderColor, borderWidth: hairlineWidth }]}>
        <Text style={[styles.groupedLabel, { color: colors.textMuted }]}>{label}</Text>
        <View style={[styles.valueLine, rest.multiline && styles.valueLineTop]}>
          {LeadingIcon ? (
            <LeadingIcon
              size={icon.size - spacing.space1}
              strokeWidth={icon.strokeWidth}
              color={colors.textMuted}
            />
          ) : null}
          <View style={[styles.valueField, ltrDigits && styles.ltr]}>{input}</View>
        </View>
        {hasError ? (
          <Text style={[styles.helper, { color: colors.error }]}>{errorText}</Text>
        ) : helperText ? (
          <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
        ) : null}
      </View>
    );
  }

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
          ltrDigits && styles.ltr,
        ]}
      >
        {input}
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
    fontFamily,
    fontSize: typography.secondary.fontSize,
    lineHeight: typography.secondary.lineHeight,
  },
  field: {
    borderRadius: radius.md,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  input: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    padding: 0,
  },
  helper: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  groupedRow: {
    gap: spacing.space1,
    padding: spacing.space4,
    borderRadius: radius.md,
  },
  groupedLabel: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  valueLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
  },
  valueField: {
    flex: 1,
  },
  groupedInput: {
    fontWeight: typography.bodyStrong.fontWeight,
  },
  // Notes (`NotesInput`, DESIGN.md §10): icon on the first line, two lines minimum, text from the top.
  valueLineTop: {
    alignItems: 'flex-start',
  },
  groupedMultiline: {
    minHeight: typography.body.lineHeight * 2,
    textAlignVertical: 'top',
  },
  ltr: {
    direction: 'ltr',
  },
});

export default TextInput;
